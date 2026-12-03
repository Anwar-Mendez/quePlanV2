-- Verificación de solo lectura del aislamiento por propietario en cuentas.
-- Falla con excepción si RLS está deshabilitada, si anon conserva privilegios o
-- si alguna política de perfiles/favoritos no restringe mediante auth.uid().
-- No escribe datos.
DO $$
DECLARE
  t text;
  p record;
  n integer;
BEGIN
  FOREACH t IN ARRAY ARRAY['perfiles', 'favoritos'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      RAISE EXCEPTION 'Falta la tabla public.%', t;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_class c
       WHERE c.oid = to_regclass('public.' || t) AND c.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'RLS deshabilitada en public.%', t;
    END IF;

    IF has_table_privilege('anon', 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE') THEN
      RAISE EXCEPTION 'anon conserva privilegios sobre public.%', t;
    END IF;

    SELECT count(*) INTO n
      FROM pg_policies WHERE schemaname = 'public' AND tablename = t;
    IF n = 0 THEN
      RAISE EXCEPTION 'public.% tiene RLS activa sin políticas: toda operación queda denegada', t;
    END IF;

    FOR p IN
      SELECT policyname, qual, with_check
        FROM pg_policies WHERE schemaname = 'public' AND tablename = t
    LOOP
      IF coalesce(p.qual, '') !~ 'auth\.uid\(\)'
         AND coalesce(p.with_check, '') !~ 'auth\.uid\(\)' THEN
        RAISE EXCEPTION 'La política % de public.% no restringe por propietario', p.policyname, t;
      END IF;
    END LOOP;

    RAISE NOTICE 'public.%: RLS activa, % políticas por propietario, anon sin privilegios', t, n;
  END LOOP;
END $$;
