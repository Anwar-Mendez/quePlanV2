-- Verificación de solo lectura del bucket público de imágenes del catálogo.
-- Falla con excepción si el bucket admite contenido grande o distinto de imagen.
-- No escribe datos.
DO $$
DECLARE
  b record;
  p record;
  mime text;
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

  FOREACH mime IN ARRAY b.allowed_mime_types LOOP
    IF mime !~ '^image/[a-z0-9.+-]+$' THEN
      RAISE EXCEPTION 'El bucket imagenes-lugares admite el tipo no permitido %', mime;
    END IF;
  END LOOP;

  FOR p IN
    SELECT policyname, cmd, roles, qual, with_check
      FROM pg_policies
     WHERE schemaname = 'storage' AND tablename = 'objects'
  LOOP
    IF p.cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
       AND p.roles && ARRAY['anon', 'authenticated', 'public']::name[]
       AND (coalesce(p.qual, '') || coalesce(p.with_check, '')) LIKE '%imagenes-lugares%' THEN
      RAISE EXCEPTION 'La política % de storage.objects permite escritura de clientes sobre imagenes-lugares', p.policyname;
    END IF;
  END LOOP;

  RAISE NOTICE 'Bucket imagenes-lugares: lectura pública, límite de % bytes y tipos %', b.file_size_limit, b.allowed_mime_types;
END $$;
