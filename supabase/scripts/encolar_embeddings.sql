-- Ejecutar exclusivamente desde SQL Editor administrativo de Supabase.
-- Sustituir el URL por el del proyecto correspondiente. No ejecutar desde cliente.
-- Recupera trabajos caducados antes de reintentar. Ejecutar sin otro lote activo.
UPDATE public.trabajos_embeddings SET estado='error',error_codigo='expired',terminado_en=now()
WHERE estado IN ('pendiente','procesando') AND vence_en < now();
WITH tokens AS MATERIALIZED (
 SELECT l.id,encode(extensions.gen_random_bytes(32),'hex') AS token
 FROM public.lugares l WHERE activo AND NOT EXISTS (
 SELECT 1 FROM public.trabajos_embeddings t WHERE t.lugar_id=l.id AND t.estado IN ('pendiente','procesando'))
 ORDER BY l.id LIMIT 6
), jobs AS (
 INSERT INTO public.trabajos_embeddings(lugar_id,token_hash)
 SELECT id,encode(extensions.digest(token,'sha256'),'hex') FROM tokens
 ON CONFLICT DO NOTHING RETURNING lugar_id
)
SELECT t.id AS lugar_id,net.http_post(
 url:='https://trwzekuhympmhtqejwui.supabase.co/functions/v1/generar-embedding-lugar',
 headers:=jsonb_build_object('Content-Type','application/json','x-job-token',t.token),
 body:='{}'::jsonb,timeout_milliseconds:=120000) AS request_id
FROM tokens t JOIN jobs j ON j.lugar_id=t.id;
