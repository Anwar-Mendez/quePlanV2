-- QuéPlan! MVP · Consultas filtradas de catálogo.
-- Migración incremental: conserva las nueve tablas existentes.
-- En la app pública se permiten lecturas, no escrituras al catálogo.
ALTER TABLE public.lugares
  ADD COLUMN IF NOT EXISTS es_demostracion boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.buscar_lugares(
  p_categoria_slug text DEFAULT NULL,
  p_compania_slug text DEFAULT NULL,
  p_intencion_slug text DEFAULT NULL,
  p_publico_objetivo text DEFAULT NULL,
  p_presupuesto_min integer DEFAULT NULL,
  p_presupuesto_max integer DEFAULT NULL,
  p_limite integer DEFAULT 20
)
RETURNS TABLE (
  id uuid,
  nombre text,
  descripcion text,
  direccion text,
  precio_min_mxn integer,
  precio_max_mxn integer,
  duracion_minutos integer,
  horarios_texto text,
  publico_objetivo text,
  es_demostracion boolean,
  categorias text[],
  etiquetas text[]
)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public, extensions
AS $func$
  SELECT
    l.id, l.nombre, l.descripcion, l.direccion,
    l.precio_min_mxn, l.precio_max_mxn, l.duracion_minutos,
    l.horarios_texto, l.publico_objetivo, l.es_demostracion,
    ARRAY(
      SELECT c.nombre
      FROM public.categorias c
      JOIN public.lugar_categoria lc ON lc.categoria_id = c.id
      WHERE lc.lugar_id = l.id ORDER BY c.nombre
    ) AS categorias,
    ARRAY(
      SELECT e.nombre
      FROM public.etiquetas e
      JOIN public.lugar_etiqueta le ON le.etiqueta_id = e.id
      WHERE le.lugar_id = l.id ORDER BY e.nombre
    ) AS etiquetas
  FROM public.lugares l
  WHERE l.activo = true
    AND (p_publico_objetivo IS NULL OR l.publico_objetivo IN ('ambos', p_publico_objetivo))
    AND (p_categoria_slug IS NULL OR EXISTS (
      SELECT 1 FROM public.lugar_categoria lc
      JOIN public.categorias c ON c.id = lc.categoria_id
      WHERE lc.lugar_id = l.id AND c.slug = p_categoria_slug
    ))
    AND (p_compania_slug IS NULL OR EXISTS (
      SELECT 1 FROM public.lugar_etiqueta le
      JOIN public.etiquetas e ON e.id = le.etiqueta_id
      WHERE le.lugar_id = l.id AND e.tipo = 'compania' AND e.slug = p_compania_slug
    ))
    AND (p_intencion_slug IS NULL OR EXISTS (
      SELECT 1 FROM public.lugar_etiqueta le
      JOIN public.etiquetas e ON e.id = le.etiqueta_id
      WHERE le.lugar_id = l.id AND e.tipo = 'intencion' AND e.slug = p_intencion_slug
    ))
    AND (
      (p_presupuesto_min IS NULL AND p_presupuesto_max IS NULL)
      OR (
        l.precio_min_mxn IS NOT NULL AND l.precio_max_mxn IS NOT NULL
        AND (p_presupuesto_min IS NULL OR l.precio_max_mxn >= p_presupuesto_min)
        AND (p_presupuesto_max IS NULL OR l.precio_min_mxn <= p_presupuesto_max)
      )
    )
  ORDER BY l.precio_min_mxn ASC NULLS LAST, l.nombre ASC, l.id ASC
  LIMIT greatest(1, least(coalesce(p_limite, 20), 50));
$func$;

-- Restricciones de privilegios del API público (RLS se mantiene).
REVOKE ALL ON TABLE
  public.lugares, public.categorias, public.lugar_categoria,
  public.etiquetas, public.lugar_etiqueta, public.imagenes_lugar,
  public.embeddings_lugar, public.perfiles, public.favoritos
FROM anon, authenticated;
GRANT SELECT ON TABLE
  public.lugares, public.categorias, public.lugar_categoria,
  public.etiquetas, public.lugar_etiqueta, public.imagenes_lugar
TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.perfiles TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.favoritos TO authenticated;
REVOKE ALL ON FUNCTION public.buscar_lugares(text,text,text,text,integer,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.buscar_lugares(text,text,text,text,integer,integer,integer) TO anon, authenticated;
