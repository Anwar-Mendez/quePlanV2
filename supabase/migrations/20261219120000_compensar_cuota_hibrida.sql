-- Compensa la reserva de cuota cuando la búsqueda híbrida falla después de reservar.
-- Es una devolución acotada: solo toca la ventana vigente y nunca deja un contador
-- en cero, así que un fallo no regala cuota ni reinicia límites.
BEGIN;

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.liberar_busqueda_hibrida_cliente(
  p_cliente_hash text
) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  request_minute timestamptz := date_trunc('minute', now());
  utc_day date := (now() AT TIME ZONE 'UTC')::date;
  released boolean := false;
BEGIN
  UPDATE public.cuota_busqueda_hibrida q
  SET solicitudes_minuto = CASE
        WHEN q.minuto = request_minute THEN GREATEST(1, q.solicitudes_minuto - 1)
        ELSE q.solicitudes_minuto END,
      solicitudes_dia = CASE
        WHEN q.dia = utc_day THEN GREATEST(1, q.solicitudes_dia - 1)
        ELSE q.solicitudes_dia END
  WHERE q.id = true
    AND (q.minuto = request_minute OR q.dia = utc_day)
    AND ((q.minuto = request_minute AND q.solicitudes_minuto > 1)
      OR (q.dia = utc_day AND q.solicitudes_dia > 1));
  IF FOUND THEN
    released := true;
  END IF;

  IF p_cliente_hash IS NOT NULL AND p_cliente_hash ~ '^[0-9a-f]{64}$' THEN
    UPDATE public.cuota_busqueda_cliente c
    SET solicitudes_minuto = CASE
          WHEN c.minuto = request_minute THEN GREATEST(1, c.solicitudes_minuto - 1)
          ELSE c.solicitudes_minuto END,
        solicitudes_dia = CASE
          WHEN c.dia = utc_day THEN GREATEST(1, c.solicitudes_dia - 1)
          ELSE c.solicitudes_dia END
    WHERE c.cliente_hash = p_cliente_hash
      AND (c.minuto = request_minute OR c.dia = utc_day)
      AND ((c.minuto = request_minute AND c.solicitudes_minuto > 1)
        OR (c.dia = utc_day AND c.solicitudes_dia > 1));
    IF FOUND THEN
      released := true;
    END IF;
  END IF;

  RETURN released;
END;
$$;

REVOKE ALL ON FUNCTION public.liberar_busqueda_hibrida_cliente(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.liberar_busqueda_hibrida_cliente(text) TO service_role;

COMMENT ON FUNCTION public.liberar_busqueda_hibrida_cliente(text) IS
  'Devuelve una reserva de cuota global y por cliente cuando la búsqueda falla; no reinicia ventanas ni deja contadores en cero.';

COMMIT;
