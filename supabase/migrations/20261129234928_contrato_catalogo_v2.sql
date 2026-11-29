-- Contrato aditivo: conserva buscar_lugares para clientes publicados.
CREATE OR REPLACE FUNCTION public.buscar_lugares_v2(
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
  categorias text[],
  etiquetas text[],
  latitud double precision,
  longitud double precision,
  portada_ruta text,
  imagenes_rutas text[],
  categorias_slugs text[],
  etiquetas_slugs text[]
)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public, extensions
AS $func$
  SELECT
    l.id, l.nombre, l.descripcion, l.direccion,
    l.precio_min_mxn, l.precio_max_mxn, l.duracion_minutos,
    l.horarios_texto, l.publico_objetivo,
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
    ) AS etiquetas,
    ST_Y(l.ubicacion::geometry), ST_X(l.ubicacion::geometry),
    (SELECT i.ruta_storage FROM public.imagenes_lugar i WHERE i.lugar_id=l.id AND i.es_portada ORDER BY i.orden, i.id LIMIT 1),
    ARRAY(SELECT i.ruta_storage FROM public.imagenes_lugar i WHERE i.lugar_id=l.id ORDER BY i.es_portada DESC, i.orden, i.id),
    ARRAY(SELECT c.slug FROM public.categorias c JOIN public.lugar_categoria lc ON lc.categoria_id=c.id WHERE lc.lugar_id=l.id ORDER BY c.slug),
    ARRAY(SELECT e.slug FROM public.etiquetas e JOIN public.lugar_etiqueta le ON le.etiqueta_id=e.id WHERE le.lugar_id=l.id ORDER BY e.slug)
  FROM public.lugares l
  WHERE l.activo = true
    AND (p_presupuesto_min IS NULL OR p_presupuesto_min >= 0)
    AND (p_presupuesto_max IS NULL OR p_presupuesto_max >= 0)
    AND (p_presupuesto_min IS NULL OR p_presupuesto_max IS NULL OR p_presupuesto_min <= p_presupuesto_max)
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
        AND (p_presupuesto_max IS NULL OR l.precio_max_mxn <= p_presupuesto_max)
      )
    )
  ORDER BY l.precio_min_mxn ASC NULLS LAST, l.nombre ASC, l.id ASC
  LIMIT greatest(1, least(coalesce(p_limite, 20), 50));
$func$;

REVOKE ALL ON FUNCTION public.buscar_lugares_v2(text,text,text,text,integer,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.buscar_lugares_v2(text,text,text,text,integer,integer,integer) TO anon, authenticated;

