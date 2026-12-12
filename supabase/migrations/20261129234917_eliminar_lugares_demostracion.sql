-- QuePlan! MVP: retirar exclusivamente los tres registros ficticios y la bandera de demostración.
-- Aplicar esta migración DESPUÉS de integrar el frontend adaptado (PR asociado).
-- No modificar migraciones históricas; no tocar los seis establecimientos reales.
BEGIN;

DELETE FROM public.lugares
WHERE es_demostracion = true
  AND id IN (
    'baf0f3ca-9ad4-4c0f-bf47-70b25af42a01', -- Café Brisa (DEMO)
    'baf0f3ca-9ad4-4c0f-bf47-70b25af42a02', -- Mesa Coral (DEMO)
    'baf0f3ca-9ad4-4c0f-bf47-70b25af42a03'  -- Bistró Horizonte (DEMO)
  );

-- PostgreSQL no permite cambiar el RETURNS TABLE de la misma firma con OR REPLACE.
-- DROP sin CASCADE: si hay dependencias nuevas, se detiene para revisarlas.
DROP FUNCTION public.buscar_lugares(text,text,text,text,integer,integer,integer);
ALTER TABLE public.lugares DROP COLUMN es_demostracion;

CREATE FUNCTION public.buscar_lugares(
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
  etiquetas text[]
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

REVOKE ALL ON FUNCTION public.buscar_lugares(text,text,text,text,integer,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.buscar_lugares(text,text,text,text,integer,integer,integer) TO anon, authenticated;

COMMIT;
