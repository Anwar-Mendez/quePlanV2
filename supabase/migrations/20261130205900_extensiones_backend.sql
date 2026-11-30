-- Extensiones requeridas por el backend. Se separan del endurecimiento de RLS
-- y de la función legacy para que un fallo de pg_net no revierta esos cambios.
BEGIN;

-- Evita bloquear el catálogo si el lock tarda; el despliegue debe hacerse en
-- una ventana de baja carga.
SET LOCAL lock_timeout = '5s';

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $check$
BEGIN
  -- Las migraciones anteriores y el worker llaman extensions.digest y
  -- extensions.gen_random_bytes. Si pgcrypto quedó en public, hay que moverlo.
  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'extensions' AND p.proname = 'digest'
  ) THEN
    RAISE EXCEPTION 'pgcrypto no está disponible en el esquema extensions; instálalo o muévelo antes de continuar';
  END IF;

  -- El despachador llama net.http_post. Comprobamos el nombre para no depender
  -- de una firma concreta entre versiones de pg_net.
  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'net' AND p.proname = 'http_post'
  ) THEN
    RAISE EXCEPTION 'pg_net no está disponible (net.http_post); habilítalo antes de continuar';
  END IF;
END $check$;

COMMIT;
