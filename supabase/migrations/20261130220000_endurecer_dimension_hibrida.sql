-- La búsqueda híbrida no debe abortar por un vector legacy con dimensión distinta.
-- El worker actual publica 384 dimensiones, pero una fila antigua o corrupta no puede
-- tumbar toda la consulta: se ignora su similitud y se conserva el fallback de catálogo.
BEGIN;

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.buscar_lugares_hibrido(
 p_embedding extensions.vector DEFAULT NULL,
 p_categoria_slug text DEFAULT NULL, p_compania_slug text DEFAULT NULL,
 p_intencion_slug text DEFAULT NULL, p_publico_objetivo text DEFAULT NULL,
 p_presupuesto_min integer DEFAULT NULL, p_presupuesto_max integer DEFAULT NULL,
 p_limite integer DEFAULT 10
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
WITH candidates AS MATERIALIZED (
 SELECT * FROM public.buscar_lugares_v2(p_categoria_slug,p_compania_slug,p_intencion_slug,p_publico_objetivo,p_presupuesto_min,p_presupuesto_max,50)
), scored AS (
 SELECT c.*, CASE WHEN p_embedding IS NOT NULL AND extensions.vector_dims(p_embedding)=384
 AND extensions.vector_norm(p_embedding)>0
 AND e.embedding IS NOT NULL AND extensions.vector_dims(e.embedding)=384
 AND extensions.vector_norm(e.embedding)>0
 THEN greatest(-1.0,least(1.0,1.0-(e.embedding OPERATOR(extensions.<=>) p_embedding))) END AS similitud
 FROM candidates c LEFT JOIN public.embeddings_lugar e ON e.lugar_id=c.id AND e.modelo='gte-small' AND e.fuente_hash IS NOT NULL
), ranked AS (
 SELECT * FROM scored ORDER BY similitud DESC NULLS LAST,precio_min_mxn ASC NULLS LAST,nombre,id LIMIT greatest(1,least(coalesce(p_limite,10),50))
)
SELECT jsonb_build_object('modo',CASE WHEN count(*)=0 THEN 'vacio' WHEN count(similitud)=0 THEN 'catalogo' ELSE 'hibrido' END,
'motivo_fallback',CASE WHEN count(*)=0 OR count(similitud)>0 THEN NULL WHEN p_embedding IS NULL THEN 'sin_vector_consulta' ELSE 'sin_embeddings_compatibles' END,
'resultados',coalesce(jsonb_agg(to_jsonb(r) ORDER BY similitud DESC NULLS LAST,precio_min_mxn ASC NULLS LAST,nombre,id),'[]'::jsonb))
FROM ranked r;
$$;

REVOKE ALL ON FUNCTION public.buscar_lugares_hibrido(extensions.vector,text,text,text,text,integer,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.buscar_lugares_hibrido(extensions.vector,text,text,text,text,integer,integer,integer) TO service_role;

COMMENT ON FUNCTION public.buscar_lugares_hibrido(extensions.vector,text,text,text,text,integer,integer,integer) IS
 'Solo service_role. Ignora embeddings nulos, sin hash o con dimensión distinta de 384 y conserva el fallback de catálogo.';

COMMIT;
