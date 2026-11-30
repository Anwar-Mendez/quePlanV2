-- Consultas de comprobación administrativa, solo lectura.
SELECT l.nombre,e.modelo,extensions.vector_dims(e.embedding) AS dimensiones,
 e.fuente_hash IS NOT NULL AS tiene_hash,extensions.vector_norm(e.embedding) AS norma
FROM public.lugares l LEFT JOIN public.embeddings_lugar e ON e.lugar_id=l.id
WHERE l.activo ORDER BY l.nombre;
SELECT estado,error_codigo,count(*) FROM public.trabajos_embeddings GROUP BY estado,error_codigo;
SELECT has_table_privilege('anon','public.embeddings_lugar','SELECT') AS anon_read,
 has_table_privilege('authenticated','public.embeddings_lugar','SELECT') AS auth_read,
 has_function_privilege('anon','public.reclamar_trabajo_embedding(text)','EXECUTE') AS anon_claim;
