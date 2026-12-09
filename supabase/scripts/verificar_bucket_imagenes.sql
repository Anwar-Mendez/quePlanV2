-- Verificación de solo lectura del bucket público de imágenes del catálogo.
-- Falla con excepción si el bucket admite contenido grande o tipos distintos de
-- JPEG, PNG y WebP, o si algún rol de cliente conserva escritura sobre el bucket.
-- Es una comprobación de configuración: no demuestra el resultado efectivo de los
-- privilegios concedidos en el proyecto desplegado.
-- No escribe datos.
DO $$
DECLARE
  b record;
  p record;
  alcance text;
  buckets text[];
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
    CONTINUE WHEN NOT (p.roles && ARRAY['anon', 'authenticated', 'public']::name[]);

    alcance := coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '');

    -- Nombrar el bucket no es condición necesaria ni suficiente: una política
    -- `FOR INSERT TO anon WITH CHECK (true)` también alcanza imagenes-lugares. Solo
    -- se acepta la política si acota bucket_id a literales de otros buckets.
    buckets := ARRAY(
      SELECT (regexp_matches(alcance, 'bucket_id[[:space:]]*=[[:space:]]*''([^'']+)''', 'g'))[1]
    );

    CONTINUE WHEN cardinality(buckets) > 0
      AND NOT ('imagenes-lugares' = ANY (buckets))
      AND alcance NOT LIKE '%imagenes-lugares%';

    RAISE EXCEPTION 'La política % de storage.objects permite escritura de clientes sin acotar el bucket a uno distinto de imagenes-lugares', p.policyname;
  END LOOP;

  RAISE NOTICE 'Bucket imagenes-lugares: lectura pública, límite de % bytes, tipos exactos % y sin escritura de clientes', b.file_size_limit, b.allowed_mime_types;
END $$;
