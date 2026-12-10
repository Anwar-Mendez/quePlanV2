-- Verificación de solo lectura del bucket público de imágenes del catálogo.
-- Falla con excepción si el bucket admite contenido grande o tipos distintos de
-- JPEG, PNG y WebP, o si algún rol de cliente conserva escritura sobre el bucket.
-- Es una comprobación de configuración y de texto: acepta una política de escritura
-- solo cuando su expresión se limita, de forma simple y sin disyunciones, a otros
-- buckets. No demuestra los privilegios efectivos del proyecto desplegado.
-- No escribe datos.
DO $$
DECLARE
  b record;
  p record;
  alcance text;
  permitidos constant text[] := ARRAY['image/jpeg', 'image/png', 'image/webp'];
BEGIN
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
      FROM pg_policies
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

    alcance := coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '');

    -- Nombrar otro bucket no basta: `bucket_id = 'otros' OR true` también alcanza
    -- imagenes-lugares, y `WITH CHECK (true)` no lo nombra. Solo se acepta un texto
    -- sin disyunción ni constante verdadera que contenga una igualdad de bucket_id
    -- y ningún literal de este bucket.
    CONTINUE WHEN alcance !~* '\mOR\M'
      AND alcance !~* '\mTRUE\M'
      AND alcance !~* 'imagenes-lugares'
      AND EXISTS (
        SELECT 1
          FROM regexp_matches(alcance, 'bucket_id[[:space:]]*=[[:space:]]*''([^'']+)''', 'gi')
      );

    RAISE EXCEPTION 'La política % de storage.objects permite escritura de clientes sin acotar el bucket a uno distinto de imagenes-lugares', p.policyname;
  END LOOP;

  RAISE NOTICE 'Bucket imagenes-lugares: lectura pública, límite de % bytes, tipos exactos % y sin escritura de clientes', b.file_size_limit, b.allowed_mime_types;
END $$;
