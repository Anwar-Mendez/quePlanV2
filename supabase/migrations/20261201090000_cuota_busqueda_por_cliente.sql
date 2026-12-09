-- Cuota de búsqueda híbrida por cliente.
-- La Edge Function envía el SHA-256 salado del grupo de red del solicitante; la
-- IP nunca se almacena. El tope global existente se conserva como respaldo.
BEGIN;

SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF to_regprocedure('public.reservar_busqueda_hibrida()') IS NULL THEN
    RAISE EXCEPTION 'Falta public.reservar_busqueda_hibrida(); aplica 20261130023845 antes de esta migración';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.cuota_busqueda_cliente (
  cliente_hash text PRIMARY KEY CHECK (cliente_hash ~ '^[0-9a-f]{64}$'),
  minuto timestamptz NOT NULL,
  dia date NOT NULL,
  solicitudes_minuto integer NOT NULL CHECK (solicitudes_minuto > 0),
  solicitudes_dia integer NOT NULL CHECK (solicitudes_dia > 0)
);

CREATE INDEX IF NOT EXISTS cuota_busqueda_cliente_dia_idx
  ON public.cuota_busqueda_cliente (dia);

ALTER TABLE public.cuota_busqueda_cliente ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cuota_busqueda_cliente FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cuota_busqueda_cliente TO service_role;

-- Una reserva consume la cuota del cliente y, si procede, también la global.
CREATE OR REPLACE FUNCTION public.reservar_busqueda_hibrida_cliente(
  p_cliente_hash text
) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  m timestamptz := date_trunc('minute', now());
  d date := (now() AT TIME ZONE 'UTC')::date;
  ok boolean;
BEGIN
  IF p_cliente_hash IS NULL OR p_cliente_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN public.reservar_busqueda_hibrida();
  END IF;

  IF EXISTS (SELECT 1 FROM public.cuota_busqueda_cliente WHERE dia < d - 1 LIMIT 1) THEN
    DELETE FROM public.cuota_busqueda_cliente WHERE dia < d - 1;
  END IF;

  INSERT INTO public.cuota_busqueda_cliente AS c
    VALUES (p_cliente_hash, m, d, 1, 1)
  ON CONFLICT (cliente_hash) DO UPDATE SET
    -- GREATEST impide que una transacción atrasada devuelva la ventana al pasado:
    -- solo una ventana posterior reinicia el contador; una anterior lo incrementa.
    minuto = GREATEST(c.minuto, m),
    dia = GREATEST(c.dia, d),
    solicitudes_minuto = CASE WHEN m > c.minuto THEN 1 ELSE c.solicitudes_minuto + 1 END,
    solicitudes_dia = CASE WHEN d > c.dia THEN 1 ELSE c.solicitudes_dia + 1 END
  WHERE (m > c.minuto OR c.solicitudes_minuto < 6)
    AND (d > c.dia OR c.solicitudes_dia < 60)
  RETURNING true INTO ok;

  IF NOT coalesce(ok, false) THEN
    RETURN false;
  END IF;

  RETURN public.reservar_busqueda_hibrida();
END;
$$;

REVOKE ALL ON FUNCTION public.reservar_busqueda_hibrida_cliente(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reservar_busqueda_hibrida_cliente(text) TO service_role;

COMMENT ON TABLE public.cuota_busqueda_cliente IS
  'Contadores por cliente (hash SHA-256 salado del grupo de red) para la cuota de la búsqueda híbrida.';
COMMENT ON FUNCTION public.reservar_busqueda_hibrida_cliente(text) IS
  'Reserva 6 solicitudes/minuto y 60/día por cliente y después aplica la cuota global de 30/minuto y 500/día.';

COMMIT;
