-- Administrador únicamente. El cron ejecuta esta misma función cada minuto.
-- Requiere indicar el proyecto de destino en la sesión:
--   SET queplan.project_ref = 'tu-ref-de-20-caracteres';
-- Para reintento manual de un lugar agotado: SELECT public.invalidar_embedding('<UUID>'::uuid);
-- Validación y despacho comparten un solo bloque: si la configuración no es válida
-- no se despacha nada ni se consumen intentos de la cola, incluso ejecutando con
-- `psql -f` sin ON_ERROR_STOP (un bloque DO es atómico).
DO $check$
DECLARE
 ref text := pg_catalog.current_setting('queplan.project_ref', true);
 despachados integer;
BEGIN
 IF ref IS NULL OR ref !~ '^[a-z0-9]{20}$' THEN
  RAISE EXCEPTION 'Falta queplan.project_ref: ejecuta SET queplan.project_ref = ''tu-ref'' antes de este script';
 END IF;
 despachados := public.despachar_embeddings(
  'https://' || ref || '.supabase.co/functions/v1/generar-embedding-lugar'
 );
 RAISE NOTICE 'Trabajos despachados: %', despachados;
END $check$;
