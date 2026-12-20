SELECT count(*) FILTER (WHERE l.activo) AS activos,
 count(*) FILTER (WHERE l.activo AND e.fuente_hash IS NOT NULL AND e.modelo='gte-small' AND extensions.vector_dims(e.embedding)=384) AS validos,
 (SELECT count(*) FROM public.cola_embeddings) AS pendientes
FROM public.lugares l LEFT JOIN public.embeddings_lugar e ON e.lugar_id=l.id;
SELECT lugar_id,intentos,reintentos_transitorios,siguiente_en,cambiado_en FROM public.cola_embeddings ORDER BY siguiente_en;
SELECT jobname,schedule,active FROM cron.job WHERE jobname='queplan-sync-embeddings';
SELECT status,start_time,end_time FROM cron.job_run_details WHERE jobid=(SELECT jobid FROM cron.job WHERE jobname='queplan-sync-embeddings') ORDER BY runid DESC LIMIT 10;
SELECT has_table_privilege('anon','public.cola_embeddings','SELECT') AS anon_read,
 has_function_privilege('authenticated','public.despachar_embeddings(text)','EXECUTE') AS auth_dispatch;
