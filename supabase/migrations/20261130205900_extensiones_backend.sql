-- Instala y verifica las dependencias del despachador antes del endurecimiento.
BEGIN;

-- Evita bloquear el catálogo si el lock tarda; el despliegue debe hacerse en
-- una ventana de baja carga.
SET LOCAL lock_timeout = '5s';

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
-- pg_net se registra en extensions y crea sus funciones en el esquema net.
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

DO $check$
BEGIN
  IF pg_catalog.to_regprocedure('extensions.digest(text,text)') IS NULL
    OR pg_catalog.to_regprocedure('extensions.gen_random_bytes(integer)') IS NULL THEN
    RAISE EXCEPTION 'El despachador requiere extensions.digest(text,text) y extensions.gen_random_bytes(integer)';
  END IF;

  IF pg_catalog.to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NULL THEN
    RAISE EXCEPTION 'El despachador requiere net.http_post(text,jsonb,jsonb,jsonb,integer)';
  END IF;
END $check$;

COMMIT;
