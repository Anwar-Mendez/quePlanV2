-- Endurecimiento del bucket público de imágenes del catálogo.
-- Se mantiene la lectura pública; se acotan tamaño y tipos para que el bucket
-- no se use como almacenamiento genérico ni admita contenido activo.
BEGIN;

SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN
    RAISE NOTICE 'storage.buckets no existe en este entorno; configura el bucket imagenes-lugares manualmente';
    RETURN;
  END IF;

  UPDATE storage.buckets
     SET public = true,
         file_size_limit = 5242880,
         allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
   WHERE id = 'imagenes-lugares';

  IF NOT FOUND THEN
    RAISE NOTICE 'El bucket imagenes-lugares no existe en este entorno';
  END IF;
END $$;

COMMIT;
