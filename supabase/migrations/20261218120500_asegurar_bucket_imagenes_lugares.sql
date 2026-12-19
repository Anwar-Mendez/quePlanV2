-- La migración 20261201091000 solo actualizaba el bucket si ya existía y, si
-- faltaba, terminaba con un aviso. Esta versión lo crea o actualiza y falla
-- explícitamente si el esquema storage no está disponible.
BEGIN;

SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN
    RAISE EXCEPTION 'storage.buckets no existe: aplica esta migración en un entorno Supabase';
  END IF;

  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES (
    'imagenes-lugares',
    'imagenes-lugares',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
  ON CONFLICT (id) DO UPDATE SET
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];
END $$;

COMMIT;
