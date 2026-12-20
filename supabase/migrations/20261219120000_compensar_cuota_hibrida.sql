-- Compensa la reserva de cuota solo en las ventanas que realmente se cobraron.
-- La reserva devuelve la ventana efectiva (una solicitud atrasada consume la
-- ventana vigente, no la suya) y la devolución exige que siga siendo la misma.
BEGIN;

SET LOCAL lock_timeout = '5s';

-- Reserva global que devuelve la ventana efectivamente incrementada.
CREATE OR REPLACE FUNCTION public.reservar_busqueda_hibrida_ventana()
RETURNS TABLE(ok boolean, minuto timestamptz, dia date)
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  request_minute timestamptz := date_trunc('minute', now());
  utc_day date := (now() AT TIME ZONE 'UTC')::date;
  granted boolean;
  charged_minute timestamptz;
  charged_day date;
BEGIN
  INSERT INTO public.cuota_busqueda_hibrida AS quota
    (id, minuto, dia, solicitudes_minuto, solicitudes_dia)
  VALUES (true, request_minute, utc_day, 1, 1)
  ON CONFLICT (id) DO UPDATE SET
    minuto = GREATEST(quota.minuto, request_minute),
    dia = GREATEST(quota.dia, utc_day),
    solicitudes_minuto = CASE
      WHEN request_minute > quota.minuto THEN 1 ELSE quota.solicitudes_minuto + 1 END,
    solicitudes_dia = CASE
      WHEN utc_day > quota.dia THEN 1 ELSE quota.solicitudes_dia + 1 END
  WHERE (request_minute > quota.minuto OR quota.solicitudes_minuto < 30)
    AND (utc_day > quota.dia OR quota.solicitudes_dia < 500)
  RETURNING true, quota.minuto, quota.dia
  INTO granted, charged_minute, charged_day;

  IF coalesce(granted, false) THEN
    RETURN QUERY SELECT true, charged_minute, charged_day;
  ELSE
    RETURN QUERY SELECT false, NULL::timestamptz, NULL::date;
  END IF;
END;
$$;

-- Contrato booleano existente, ahora sobre la reserva con ventana.
CREATE OR REPLACE FUNCTION public.reservar_busqueda_hibrida() RETURNS boolean
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$ SELECT ok FROM public.reservar_busqueda_hibrida_ventana() $$;

-- Reserva conjunta (global y cliente) que devuelve ambas ventanas cobradas.
CREATE OR REPLACE FUNCTION public.reservar_busqueda_hibrida_cliente_ventana(
  p_cliente_hash text
) RETURNS TABLE(
  ok boolean,
  minuto timestamptz,
  dia date,
  cliente_minuto timestamptz,
  cliente_dia date
)
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  request_minute timestamptz := date_trunc('minute', now());
  utc_day date := (now() AT TIME ZONE 'UTC')::date;
  global_minute timestamptz;
  global_day date;
  client_minute timestamptz;
  client_day date;
  granted boolean;
BEGIN
  IF p_cliente_hash IS NULL OR p_cliente_hash !~ '^[0-9a-f]{64}$' THEN
    SELECT g.ok, g.minuto, g.dia
      INTO granted, global_minute, global_day
      FROM public.reservar_busqueda_hibrida_ventana() g;
    RETURN QUERY SELECT coalesce(granted, false), global_minute, global_day,
      NULL::timestamptz, NULL::date;
    RETURN;
  END IF;

  BEGIN
    -- Toda reserva conjunta toma primero el lock de la cuota global.
    SELECT g.ok, g.minuto, g.dia
      INTO granted, global_minute, global_day
      FROM public.reservar_busqueda_hibrida_ventana() g;
    IF NOT coalesce(granted, false) THEN
      RETURN QUERY SELECT false, NULL::timestamptz, NULL::date,
        NULL::timestamptz, NULL::date;
      RETURN;
    END IF;

    INSERT INTO public.cuota_busqueda_cliente AS quota
      (cliente_hash, minuto, dia, solicitudes_minuto, solicitudes_dia)
    VALUES (p_cliente_hash, request_minute, utc_day, 1, 1)
    ON CONFLICT (cliente_hash) DO UPDATE SET
      minuto = GREATEST(quota.minuto, request_minute),
      dia = GREATEST(quota.dia, utc_day),
      solicitudes_minuto = CASE
        WHEN request_minute > quota.minuto THEN 1 ELSE quota.solicitudes_minuto + 1 END,
      solicitudes_dia = CASE
        WHEN utc_day > quota.dia THEN 1 ELSE quota.solicitudes_dia + 1 END
    WHERE (request_minute > quota.minuto OR quota.solicitudes_minuto < 6)
      AND (utc_day > quota.dia OR quota.solicitudes_dia < 60)
    RETURNING true, quota.minuto, quota.dia
    INTO granted, client_minute, client_day;

    IF NOT coalesce(granted, false) THEN
      -- El manejador revierte la reserva global de esta subtransacción.
      RAISE SQLSTATE 'QP001' USING MESSAGE = 'Cuota del cliente agotada';
    END IF;

    DELETE FROM public.cuota_busqueda_cliente c WHERE c.dia < utc_day - 1;
    RETURN QUERY SELECT true, global_minute, global_day, client_minute, client_day;
  EXCEPTION
    WHEN SQLSTATE 'QP001' THEN
      RETURN QUERY SELECT false, NULL::timestamptz, NULL::date,
        NULL::timestamptz, NULL::date;
  END;
END;
$$;

-- Contrato booleano existente para los llamadores anteriores.
CREATE OR REPLACE FUNCTION public.reservar_busqueda_hibrida_cliente(
  p_cliente_hash text
) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$ SELECT ok FROM public.reservar_busqueda_hibrida_cliente_ventana(p_cliente_hash) $$;

-- Reserva con reintento que conserva las ventanas cobradas para poder devolverlas.
CREATE OR REPLACE FUNCTION public.reservar_busqueda_hibrida_detallada(
  p_cliente_hash text
) RETURNS TABLE(
  demora integer,
  minuto timestamptz,
  dia date,
  cliente_minuto timestamptz,
  cliente_dia date
)
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  request_minute timestamptz := date_trunc('minute', now());
  utc_day date := (now() AT TIME ZONE 'UTC')::date;
  granted boolean;
  g_minute timestamptz;
  g_day date;
  c_minute timestamptz;
  c_day date;
  global_retry_at timestamptz;
  client_retry_at timestamptz;
  retry_at timestamptz;
BEGIN
  SELECT r.ok, r.minuto, r.dia, r.cliente_minuto, r.cliente_dia
    INTO granted, g_minute, g_day, c_minute, c_day
    FROM public.reservar_busqueda_hibrida_cliente_ventana(p_cliente_hash) r;

  IF coalesce(granted, false) THEN
    RETURN QUERY SELECT 0, g_minute, g_day, c_minute, c_day;
    RETURN;
  END IF;

  -- Una negativa no consume cuota. Si ambas ventanas están agotadas, prevalece
  -- la que termina más tarde.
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
  RETURN QUERY SELECT
    GREATEST(1, coalesce(ceil(extract(epoch FROM (retry_at - now())))::integer, 60)),
    NULL::timestamptz, NULL::date, NULL::timestamptz, NULL::date;
END;
$$;

-- Contrato entero existente, ahora con la misma lógica de reserva.
CREATE OR REPLACE FUNCTION public.reservar_busqueda_hibrida_con_reintento(
  p_cliente_hash text
) RETURNS integer
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$ SELECT demora FROM public.reservar_busqueda_hibrida_detallada(p_cliente_hash) $$;

-- Las firmas anteriores no recibían las ventanas y podían descontar cargos ajenos.
DROP FUNCTION IF EXISTS public.liberar_busqueda_hibrida_cliente(text);
DROP FUNCTION IF EXISTS public.liberar_busqueda_hibrida_cliente(text,timestamptz,date,timestamptz,date);

-- Cada contador se devuelve solo si su propia ventana sigue vigente: un cambio de
-- minuto no impide devolver el día UTC (y el minuto nuevo nunca se descuenta).
-- `p_devolver_global` conserva el cargo global cuando la inferencia ya se ejecutó:
-- la cuota global acota el trabajo iniciado, no solo las solicitudes rechazadas.
CREATE OR REPLACE FUNCTION public.liberar_busqueda_hibrida_cliente(
  p_cliente_hash text,
  p_minuto timestamptz,
  p_dia date,
  p_cliente_minuto timestamptz,
  p_cliente_dia date,
  p_devolver_global boolean DEFAULT true
) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  released boolean := false;
  affected integer;
BEGIN
  IF coalesce(p_devolver_global, true) THEN
    IF p_minuto IS NOT NULL THEN
      UPDATE public.cuota_busqueda_hibrida q
      SET solicitudes_minuto = GREATEST(1, q.solicitudes_minuto - 1)
      WHERE q.id = true
        AND q.minuto = p_minuto
        AND q.solicitudes_minuto > 1;
      GET DIAGNOSTICS affected = ROW_COUNT;
      IF affected > 0 THEN released := true; END IF;
    END IF;

    IF p_dia IS NOT NULL THEN
      UPDATE public.cuota_busqueda_hibrida q
      SET solicitudes_dia = GREATEST(1, q.solicitudes_dia - 1)
      WHERE q.id = true
        AND q.dia = p_dia
        AND q.solicitudes_dia > 1;
      GET DIAGNOSTICS affected = ROW_COUNT;
      IF affected > 0 THEN released := true; END IF;
    END IF;
  END IF;

  IF p_cliente_hash IS NOT NULL AND p_cliente_hash ~ '^[0-9a-f]{64}$' THEN
    IF p_cliente_minuto IS NOT NULL THEN
      UPDATE public.cuota_busqueda_cliente c
      SET solicitudes_minuto = GREATEST(1, c.solicitudes_minuto - 1)
      WHERE c.cliente_hash = p_cliente_hash
        AND c.minuto = p_cliente_minuto
        AND c.solicitudes_minuto > 1;
      GET DIAGNOSTICS affected = ROW_COUNT;
      IF affected > 0 THEN released := true; END IF;
    END IF;

    IF p_cliente_dia IS NOT NULL THEN
      UPDATE public.cuota_busqueda_cliente c
      SET solicitudes_dia = GREATEST(1, c.solicitudes_dia - 1)
      WHERE c.cliente_hash = p_cliente_hash
        AND c.dia = p_cliente_dia
        AND c.solicitudes_dia > 1;
      GET DIAGNOSTICS affected = ROW_COUNT;
      IF affected > 0 THEN released := true; END IF;
    END IF;
  END IF;

  RETURN released;
END;
$$;

REVOKE ALL ON FUNCTION public.reservar_busqueda_hibrida_ventana() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reservar_busqueda_hibrida_cliente_ventana(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reservar_busqueda_hibrida_detallada(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.liberar_busqueda_hibrida_cliente(text,timestamptz,date,timestamptz,date,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_busqueda_hibrida_ventana() TO service_role;
GRANT EXECUTE ON FUNCTION public.reservar_busqueda_hibrida_cliente_ventana(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.reservar_busqueda_hibrida_detallada(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.liberar_busqueda_hibrida_cliente(text,timestamptz,date,timestamptz,date,boolean)
  TO service_role;

COMMENT ON FUNCTION public.reservar_busqueda_hibrida_ventana() IS
  'Reserva la cuota global y devuelve la ventana que realmente se incrementó.';
COMMENT ON FUNCTION public.reservar_busqueda_hibrida_cliente_ventana(text) IS
  'Reserva cuota global y por cliente; devuelve ambas ventanas cobradas.';
COMMENT ON FUNCTION public.reservar_busqueda_hibrida_detallada(text) IS
  'Reserva ambas cuotas; devuelve 0 y las ventanas cobradas, o los segundos de espera.';
COMMENT ON FUNCTION public.liberar_busqueda_hibrida_cliente(text,timestamptz,date,timestamptz,date,boolean) IS
  'Devuelve cada contador solo si su ventana sigue vigente; nunca deja contadores en cero y puede conservar el cargo global.';

COMMIT;
