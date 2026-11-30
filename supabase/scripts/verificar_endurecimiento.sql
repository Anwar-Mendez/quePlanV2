-- QA de endurecimiento del backend. Ejecutar como administrador en un entorno
-- con catálogo activo y con ON_ERROR_STOP (psql -v ON_ERROR_STOP=1).
-- Todo lo que inserta se revierte con ROLLBACK.
DO $check$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.perfiles'::regclass) THEN
    RAISE EXCEPTION 'RLS deshabilitado en perfiles';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.favoritos'::regclass) THEN
    RAISE EXCEPTION 'RLS deshabilitado en favoritos';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.embeddings_lugar'::regclass) THEN
    RAISE EXCEPTION 'RLS deshabilitado en embeddings_lugar';
  END IF;

  -- RLS habilitada y sin políticas = denegación por defecto. Si alguien agrega
  -- una política, este QA debe revisarse antes de darlo por bueno.
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN ('perfiles', 'favoritos')
  ) THEN
    RAISE EXCEPTION 'Hay políticas RLS en perfiles/favoritos; revisar el acceso antes de continuar';
  END IF;
  IF (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'authenticated') THEN
    RAISE EXCEPTION 'authenticated tiene BYPASSRLS; el aislamiento no está garantizado';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.lugares WHERE activo) THEN
    RAISE EXCEPTION 'No hay lugares activos para probar la cola';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.lugares l
    WHERE l.activo
      AND NOT EXISTS (
        SELECT 1 FROM public.trabajos_embeddings t
        WHERE t.lugar_id = l.id AND t.estado IN ('pendiente', 'procesando')
      )
  ) THEN
    RAISE EXCEPTION 'Todos los lugares activos tienen trabajos pendientes; reintentar después';
  END IF;
END $check$;

BEGIN;

-- Evita chocar con el índice único parcial de trabajos activos por lugar.
INSERT INTO public.trabajos_embeddings (lugar_id, token_hash, revision_sync)
SELECT l.id, repeat('e', 64), gen_random_uuid()
FROM public.lugares l
WHERE l.activo
  AND NOT EXISTS (
    SELECT 1 FROM public.trabajos_embeddings t
    WHERE t.lugar_id = l.id AND t.estado IN ('pendiente', 'procesando')
  )
ORDER BY l.id
LIMIT 1;

DO $check$
DECLARE claimed integer;
BEGIN
  SELECT count(*) INTO claimed
  FROM public.reclamar_trabajo_embedding(repeat('e', 64));

  IF claimed <> 0 THEN
    RAISE EXCEPTION 'La función legacy reclamó % trabajo(s) con revision_sync', claimed;
  END IF;
END $check$;

ROLLBACK;
