-- Ejecutar después de desplegar el worker v5 y aplicar la migración.
-- No incluye claves. El ref del proyecto se pasa por configuración de sesión:
--   SET queplan.project_ref = 'tu-ref-de-20-caracteres';
-- y después se ejecuta este archivo. Reejecutarlo no falla ni duplica el cron.
-- Todo va en una sola transacción: si la validación o el reemplazo fallan, se
-- revierte todo y la programación anterior sigue vigente (verificado con pg_cron
-- 1.6: cron.schedule y cron.unschedule respetan COMMIT y ROLLBACK).
BEGIN;

DO $check$ BEGIN
 IF pg_catalog.to_regprocedure('cron.schedule(text,text,text)') IS NULL THEN
  RAISE EXCEPTION 'pg_cron no está disponible: falta cron.schedule(text,text,text)';
 END IF;
END $check$;

DO $check$
DECLARE
 ref text := pg_catalog.current_setting('queplan.project_ref', true);
BEGIN
 IF ref IS NULL OR ref !~ '^[a-z0-9]{20}$' THEN
  RAISE EXCEPTION 'Falta queplan.project_ref: ejecuta SET queplan.project_ref = ''tu-ref'' antes de este script';
 END IF;
END $check$;

-- Idempotente: retira la programación anterior antes de crear la nueva.
DO $check$ BEGIN
 IF pg_catalog.to_regclass('cron.job') IS NOT NULL
   AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'queplan-sync-embeddings') THEN
  PERFORM cron.unschedule('queplan-sync-embeddings');
 END IF;
END $check$;

SELECT cron.schedule(
 'queplan-sync-embeddings',
 '* * * * *',
 pg_catalog.format(
  'SELECT public.despachar_embeddings(%L)',
  'https://' || pg_catalog.current_setting('queplan.project_ref')
   || '.supabase.co/functions/v1/generar-embedding-lugar'
 )
);

COMMIT;
-- Para pausar: SELECT cron.unschedule('queplan-sync-embeddings');
