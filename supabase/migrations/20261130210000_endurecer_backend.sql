-- Endurecimiento del backend: extensiones requeridas, RLS explícita y
-- compatibilidad segura entre el worker legacy y los trabajos con revisión.
-- Migración aditiva: no cambia contratos públicos ni datos del catálogo.

BEGIN;

-- Las extensiones se crean en 20261130205900. Aquí solo se aplica el
-- endurecimiento para que un fallo de pg_net no revierta RLS ni v1.
-- ENABLE RLS toma ACCESS EXCLUSIVE; limita la espera y aplica en baja carga.
SET LOCAL lock_timeout = '5s';

-- Las concesiones DML a authenticated no deben quedar activas sin políticas
-- por fila. RLS habilitada sin políticas deniega por defecto; las políticas
-- reales, si existen en producción, se conservan. embeddings_lugar no tiene
-- grants a authenticated, pero se incluye como defensa en profundidad.
ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favoritos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.embeddings_lugar ENABLE ROW LEVEL SECURITY;

-- El worker v4 (legacy) solo puede reclamar trabajos antiguos sin revisión.
-- Los trabajos creados por el despachador v2 llevan revision_sync y deben
-- reclamarse con reclamar_trabajo_embedding_v2, que valida la revisión y la
-- publicación atómica. Así un worker antiguo no puede saltarse ese control.
CREATE OR REPLACE FUNCTION public.reclamar_trabajo_embedding(p_hash text)
RETURNS TABLE(id uuid, lugar_id uuid)
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
 UPDATE public.trabajos_embeddings t SET estado='procesando'
 WHERE t.token_hash=p_hash AND t.estado='pendiente' AND t.vence_en>now()
   AND t.revision_sync IS NULL
 RETURNING t.id,t.lugar_id;
$$;

REVOKE ALL ON FUNCTION public.reclamar_trabajo_embedding(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reclamar_trabajo_embedding(text) TO service_role;

COMMENT ON FUNCTION public.reclamar_trabajo_embedding(text) IS
  'Legacy: solo trabajos sin revision_sync. Los trabajos nuevos usan reclamar_trabajo_embedding_v2.';
COMMENT ON FUNCTION public.reclamar_trabajo_embedding_v2(text) IS
  'Vigente: reclama trabajos con revision_sync y exige publicación atómica.';

COMMIT;
