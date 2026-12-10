-- Verificación de solo lectura del bucket público de imágenes del catálogo.
-- Falla con excepción si el bucket admite contenido grande o tipos distintos de
-- JPEG, PNG y WebP. Para las políticas de escritura de clientes, comprueba que
-- cada cláusula aplicable compare bucket_id por igualdad con otro bucket.
-- El resultado describe la configuración y el texto de las políticas.
-- No escribe datos.
DO $$
DECLARE
  b record;
  p record;
  invalid_clause text;
  original_search_path text := pg_catalog.current_setting('search_path');
  bucket_equality constant text :=
    $pattern$^\(\s*(?:bucket_id\s*=\s*'([^'\\]+)'::text|'([^'\\]+)'::text\s*=\s*bucket_id)\s*\)$pattern$;
  permitidos constant text[] := ARRAY['image/jpeg', 'image/png', 'image/webp'];
BEGIN
  -- La ruta de búsqueda determina cuándo pg_policies califica los operadores.
  PERFORM pg_catalog.set_config('search_path', 'pg_catalog', true);

  IF to_regclass('storage.buckets') IS NULL THEN
    RAISE EXCEPTION 'storage.buckets no existe en este entorno';
  END IF;

  SELECT bk.public, bk.file_size_limit, bk.allowed_mime_types
    INTO b
    FROM storage.buckets bk
   WHERE bk.id = 'imagenes-lugares';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Falta el bucket imagenes-lugares';
  END IF;

  IF NOT b.public THEN
    RAISE EXCEPTION 'El bucket imagenes-lugares debe ser de lectura pública para el catálogo';
  END IF;

  IF b.file_size_limit IS NULL OR b.file_size_limit > 5242880 THEN
    RAISE EXCEPTION 'El bucket imagenes-lugares debe limitar cada archivo a 5 MB (actual: %)', b.file_size_limit;
  END IF;

  IF b.allowed_mime_types IS NULL OR cardinality(b.allowed_mime_types) = 0 THEN
    RAISE EXCEPTION 'El bucket imagenes-lugares debe declarar allowed_mime_types';
  END IF;

  -- Se compara la lista completa, no solo que cada tipo empiece por image/.
  IF ARRAY(SELECT unnest(b.allowed_mime_types) ORDER BY 1) <> permitidos THEN
    RAISE EXCEPTION 'El bucket imagenes-lugares debe admitir exactamente image/jpeg, image/png e image/webp (actual: %)', b.allowed_mime_types;
  END IF;

  FOR p IN
    SELECT policyname, cmd, roles, qual, with_check
      FROM pg_catalog.pg_policies
     WHERE schemaname = 'storage' AND tablename = 'objects'
  LOOP
    CONTINUE WHEN p.cmd NOT IN ('INSERT', 'UPDATE', 'DELETE', 'ALL');

    -- PostgreSQL aplica la política a quien hereda el rol nombrado en TO, no solo a
    -- anon/authenticated escritos tal cual. `public` no es un rol y pg_has_role no
    -- lo acepta: el CASE evita evaluarlo.
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM unnest(p.roles) AS r(rol)
       WHERE CASE WHEN r.rol = 'public'::name THEN true
                  ELSE pg_has_role('anon'::name, r.rol, 'USAGE'::text)
                       OR pg_has_role('authenticated'::name, r.rol, 'USAGE'::text)
             END
    );

    -- UPDATE y ALL reutilizan USING para comprobar la fila nueva cuando se omite WITH CHECK.
    SELECT candidate.clause
      INTO invalid_clause
      FROM (VALUES
        ('USING', p.qual, p.cmd IN ('UPDATE', 'DELETE', 'ALL')),
        ('WITH CHECK', coalesce(p.with_check, p.qual), p.cmd IN ('INSERT', 'UPDATE', 'ALL'))
      ) AS candidate(clause, predicate, applies)
      CROSS JOIN LATERAL (
        SELECT regexp_match(candidate.predicate, bucket_equality) AS buckets
      ) AS matched
     WHERE candidate.applies
       AND (coalesce(matched.buckets[1], matched.buckets[2]) <> 'imagenes-lugares') IS NOT TRUE
     LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'La política % de storage.objects permite escritura de clientes sin acotar % a un bucket distinto de imagenes-lugares', p.policyname, invalid_clause;
    END IF;
  END LOOP;

  PERFORM pg_catalog.set_config('search_path', original_search_path, true);
  RAISE NOTICE 'Bucket imagenes-lugares: lectura pública, límite de % bytes, tipos exactos % y cláusulas de escritura de clientes acotadas a otros buckets', b.file_size_limit, b.allowed_mime_types;
END $$;
