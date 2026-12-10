-- Conserva el contrato booleano y la reserva atómica existentes. La nueva RPC
-- devuelve 0 si reserva o los segundos hasta que se liberen los límites activos.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE FUNCTION public.reservar_busqueda_hibrida_con_reintento(
  p_cliente_hash text
) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  request_minute timestamptz := date_trunc('minute', now());
  utc_day date := (now() AT TIME ZONE 'UTC')::date;
  global_retry_at timestamptz;
  client_retry_at timestamptz;
  retry_at timestamptz;
BEGIN
  IF public.reservar_busqueda_hibrida_cliente(p_cliente_hash) THEN
    RETURN 0;
  END IF;

  -- Una negativa no consume ninguna cuota. Consultamos ambas ventanas:
  -- si están agotadas simultáneamente, prevalece la que termina más tarde.
  SELECT GREATEST(
    CASE WHEN q.minuto >= request_minute AND q.solicitudes_minuto >= 30
      THEN q.minuto + interval '1 minute' END,
    CASE WHEN q.dia >= utc_day AND q.solicitudes_dia >= 500
      THEN ((q.dia + 1)::timestamp AT TIME ZONE 'UTC') END)
  INTO global_retry_at
  FROM public.cuota_busqueda_hibrida q WHERE q.id = true;

  IF p_cliente_hash IS NOT NULL AND p_cliente_hash ~ '^[0-9a-f]{64}$' THEN
    SELECT GREATEST(
      CASE WHEN q.minuto >= request_minute AND q.solicitudes_minuto >= 6
        THEN q.minuto + interval '1 minute' END,
      CASE WHEN q.dia >= utc_day AND q.solicitudes_dia >= 60
        THEN ((q.dia + 1)::timestamp AT TIME ZONE 'UTC') END)
    INTO client_retry_at
    FROM public.cuota_busqueda_cliente q WHERE q.cliente_hash = p_cliente_hash;
  END IF;

  retry_at := GREATEST(global_retry_at, client_retry_at);
  -- Si otra transacción avanzó la ventana mientras consultábamos, conserva
  -- un respaldo acotado. Redondear hacia arriba evita reintentar antes del reset.
  RETURN GREATEST(1, coalesce(ceil(extract(epoch FROM (retry_at - now())))::integer, 60));
END;
$$;

REVOKE ALL ON FUNCTION public.reservar_busqueda_hibrida_con_reintento(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_busqueda_hibrida_con_reintento(text) TO service_role;

COMMENT ON FUNCTION public.reservar_busqueda_hibrida_con_reintento(text) IS
  'Reserva ambas cuotas atómicamente; 0 si concede, o segundos hasta la próxima ventana disponible si rechaza.';

COMMIT;
