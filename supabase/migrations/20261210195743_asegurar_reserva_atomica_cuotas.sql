BEGIN;

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.reservar_busqueda_hibrida() RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  request_minute timestamptz := date_trunc('minute', now());
  utc_day date := (now() AT TIME ZONE 'UTC')::date;
  reserved boolean;
BEGIN
  INSERT INTO public.cuota_busqueda_hibrida AS quota
    (id, minuto, dia, solicitudes_minuto, solicitudes_dia)
  VALUES (true, request_minute, utc_day, 1, 1)
  ON CONFLICT (id) DO UPDATE SET
    -- Una solicitud atrasada consume la ventana más reciente sin reiniciarla.
    minuto = GREATEST(quota.minuto, request_minute),
    dia = GREATEST(quota.dia, utc_day),
    solicitudes_minuto = CASE
      WHEN request_minute > quota.minuto THEN 1 ELSE quota.solicitudes_minuto + 1 END,
    solicitudes_dia = CASE
      WHEN utc_day > quota.dia THEN 1 ELSE quota.solicitudes_dia + 1 END
  WHERE (request_minute > quota.minuto OR quota.solicitudes_minuto < 30)
    AND (utc_day > quota.dia OR quota.solicitudes_dia < 500)
  RETURNING true INTO reserved;

  RETURN coalesce(reserved, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.reservar_busqueda_hibrida_cliente(
  p_cliente_hash text
) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  request_minute timestamptz := date_trunc('minute', now());
  utc_day date := (now() AT TIME ZONE 'UTC')::date;
  reserved boolean;
BEGIN
  IF p_cliente_hash IS NULL OR p_cliente_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN public.reservar_busqueda_hibrida();
  END IF;

  BEGIN
    -- Toda reserva conjunta toma primero el lock de la cuota global.
    IF NOT public.reservar_busqueda_hibrida() THEN
      RETURN false;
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
    RETURNING true INTO reserved;

    IF NOT coalesce(reserved, false) THEN
      -- El manejador revierte la reserva global de esta subtransacción.
      RAISE SQLSTATE 'QP001' USING MESSAGE = 'Cuota del cliente agotada';
    END IF;

    DELETE FROM public.cuota_busqueda_cliente WHERE dia < utc_day - 1;
    RETURN true;
  EXCEPTION
    WHEN SQLSTATE 'QP001' THEN
      RETURN false;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.reservar_busqueda_hibrida() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_busqueda_hibrida() TO service_role;
REVOKE ALL ON FUNCTION public.reservar_busqueda_hibrida_cliente(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_busqueda_hibrida_cliente(text) TO service_role;

COMMENT ON FUNCTION public.reservar_busqueda_hibrida_cliente(text) IS
  'Reserva de forma atómica la cuota global de 30/minuto y 500/día y la de cliente de 6/minuto y 60/día.';

COMMIT;
