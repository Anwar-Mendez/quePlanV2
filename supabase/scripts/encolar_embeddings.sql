-- Administrador únicamente. El cron ejecuta esta misma función cada minuto.
-- Requiere indicar el proyecto de destino en la sesión:
--   SET queplan.project_ref = 'tu-ref-de-20-caracteres';
-- Para reintento manual de un lugar agotado: SELECT public.invalidar_embedding('<UUID>'::uuid);
DO $check$
DECLARE
 ref text := pg_catalog.current_setting('queplan.project_ref', true);
BEGIN
 IF ref IS NULL OR ref !~ '^[a-z0-9]{20}$' THEN
  RAISE EXCEPTION 'Falta queplan.project_ref: ejecuta SET queplan.project_ref = ''tu-ref'' antes de este script';
 END IF;
END $check$;

SELECT public.despachar_embeddings(
 'https://' || pg_catalog.current_setting('queplan.project_ref')
  || '.supabase.co/functions/v1/generar-embedding-lugar'
);
