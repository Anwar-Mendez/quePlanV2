-- Ejecutar después de desplegar el worker v5 y aplicar la migración.
-- Ajustar el dominio al proyecto de destino. No incluir claves.
DO $check$ BEGIN
 IF pg_catalog.to_regprocedure('cron.schedule(text,text,text)') IS NULL THEN
  RAISE EXCEPTION 'pg_cron no está disponible: falta cron.schedule(text,text,text)';
 END IF;
END $check$;
SELECT cron.schedule('queplan-sync-embeddings','* * * * *',
 $$SELECT public.despachar_embeddings('https://trwzekuhympmhtqejwui.supabase.co/functions/v1/generar-embedding-lugar')$$);
-- Para pausar: SELECT cron.unschedule('queplan-sync-embeddings');
