-- Verificación de solo lectura del aislamiento por propietario en cuentas.
-- Falla con excepción si RLS está deshabilitada, si anon conserva privilegios o si
-- alguna política de perfiles/favoritos no acota el propietario con auth.uid() en
-- cada comando que cubre.
-- Es una comprobación de configuración: exige que auth.uid() participe en una
-- comparación de propietario, porque mencionarlo no basta (`auth.uid() IS NOT
-- NULL` no restringe ninguna fila). No demuestra por sí sola el aislamiento
-- efectivo del proyecto desplegado.
-- No escribe datos.
DO $$
DECLARE
  t text;
  p record;
  n integer;
  -- auth.uid() como operando de una comparación, en cualquiera de los dos lados.
  acota constant text :=
    'auth\.uid\(\)\s*(=|<>|!=|<|>|\sIN\s|\sIS\s+NOT\s+DISTINCT\s+FROM\s)' ||
    '|(=|<>|!=|<|>|\sIN\s)\s*\(?\s*auth\.uid\(\)';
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
      SELECT policyname, cmd, qual, with_check
        FROM pg_policies WHERE schemaname = 'public' AND tablename = t
    LOOP
      -- USING decide qué filas se leen y, en UPDATE/ALL sin WITH CHECK, también
      -- las que se pueden escribir: PostgreSQL reutiliza USING como WITH CHECK.
      IF p.cmd IN ('SELECT', 'UPDATE', 'DELETE', 'ALL')
         AND coalesce(p.qual, '') !~ acota THEN
        RAISE EXCEPTION 'La política % de public.% no acota el propietario en USING para %: falta una comparación con auth.uid()', p.policyname, t, p.cmd;
      END IF;

      -- INSERT no admite USING: el alcance de las filas nuevas es WITH CHECK.
      IF p.cmd = 'INSERT' AND coalesce(p.with_check, '') !~ acota THEN
        RAISE EXCEPTION 'La política % de public.% no acota el propietario en WITH CHECK para INSERT', p.policyname, t;
      END IF;

      IF p.cmd IN ('UPDATE', 'ALL')
         AND coalesce(p.with_check, '') <> ''
         AND p.with_check !~ acota THEN
        RAISE EXCEPTION 'La política % de public.% no acota el propietario en WITH CHECK para %', p.policyname, t, p.cmd;
      END IF;
    END LOOP;

    RAISE NOTICE 'public.%: RLS activa, % políticas con propietario acotado por comando, anon sin privilegios', t, n;
  END LOOP;
END $$;
