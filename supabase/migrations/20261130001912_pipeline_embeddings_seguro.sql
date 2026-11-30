-- Pipeline de embeddings: acceso exclusivamente de servidor.
ALTER TABLE public.embeddings_lugar ADD COLUMN IF NOT EXISTS fuente_hash text;
CREATE TABLE public.trabajos_embeddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lugar_id uuid NOT NULL REFERENCES public.lugares(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash)=64),
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','procesando','completado','omitido','error')),
  creado_en timestamptz NOT NULL DEFAULT now(),
  vence_en timestamptz NOT NULL DEFAULT (now()+interval '10 minutes'),
  terminado_en timestamptz,
  error_codigo text
);
ALTER TABLE public.trabajos_embeddings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trabajos_embeddings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trabajos_embeddings TO service_role;
CREATE INDEX trabajos_embeddings_lugar_idx ON public.trabajos_embeddings(lugar_id);
CREATE UNIQUE INDEX trabajos_embeddings_un_activo ON public.trabajos_embeddings(lugar_id) WHERE estado IN ('pendiente','procesando');
REVOKE ALL ON public.embeddings_lugar FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.embeddings_lugar TO service_role;
CREATE FUNCTION public.reclamar_trabajo_embedding(p_hash text)
RETURNS TABLE(id uuid, lugar_id uuid)
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
 UPDATE public.trabajos_embeddings t SET estado='procesando'
 WHERE t.token_hash=p_hash AND t.estado='pendiente' AND t.vence_en>now()
 RETURNING t.id,t.lugar_id;
$$;
REVOKE ALL ON FUNCTION public.reclamar_trabajo_embedding(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reclamar_trabajo_embedding(text) TO service_role;
CREATE FUNCTION public.fuente_embedding_lugar(p_id uuid)
RETURNS TABLE(id uuid,nombre text,descripcion text,direccion text,publico_objetivo text,categorias text[],etiquetas text[])
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
 SELECT l.id,l.nombre,l.descripcion,l.direccion,l.publico_objetivo,
 ARRAY(SELECT c.nombre FROM public.categorias c JOIN public.lugar_categoria lc ON lc.categoria_id=c.id WHERE lc.lugar_id=l.id ORDER BY c.slug),
 ARRAY(SELECT e.nombre FROM public.etiquetas e JOIN public.lugar_etiqueta le ON le.etiqueta_id=e.id WHERE le.lugar_id=l.id ORDER BY e.tipo,e.slug)
 FROM public.lugares l WHERE l.id=p_id AND l.activo=true;
$$;
REVOKE ALL ON FUNCTION public.fuente_embedding_lugar(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fuente_embedding_lugar(uuid) TO service_role;
