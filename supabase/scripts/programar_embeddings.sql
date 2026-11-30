-- Ejecutar después de desplegar el worker v5 y aplicar la migración.
-- Ajustar el dominio al proyecto de destino. No incluir claves.
SELECT cron.schedule('queplan-sync-embeddings','* * * * *',
 $$SELECT public.despachar_embeddings('https://trwzekuhympmhtqejwui.supabase.co/functions/v1/generar-embedding-lugar')$$);
-- Para pausar: SELECT cron.unschedule('queplan-sync-embeddings');
