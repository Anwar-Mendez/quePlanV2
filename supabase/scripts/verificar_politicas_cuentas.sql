-- Verificación de solo lectura del aislamiento por propietario en cuentas.
-- Falla con excepción si RLS está deshabilitada, si anon conserva privilegios
-- CRUD de tabla o de columna, o si
-- alguna política de perfiles/favoritos no acota el propietario con auth.uid() en
-- cada comando que cubre.
-- Comprueba que el predicado completo sea una igualdad entre la columna de
-- propietario y auth.uid(), directa o mediante la subconsulta escalar que usa
-- producción. El aislamiento efectivo requiere pruebas adicionales por rol.
-- No escribe datos.
DO $$
DECLARE
  t text;
  p record;
  n integer;
  propietario text;
  acota text;
  ruta_busqueda text := pg_catalog.current_setting('search_path');
  -- pg_policies puede representar la subconsulta como ( SELECT auth.uid() AS uid).
  identidad constant text :=
    '(auth\.uid\(\)|\(\s*SELECT\s+auth\.uid\(\)(\s+AS\s+uid)?\s*\))';
BEGIN
  -- La ruta de búsqueda también afecta cómo pg_policies califica auth.uid().
  PERFORM pg_catalog.set_config('search_path', 'pg_catalog', true);

  FOREACH t IN ARRAY ARRAY['perfiles', 'favoritos'] LOOP
    propietario := CASE t WHEN 'perfiles' THEN 'id' ELSE 'usuario_id' END;
    acota := format(
      '^\s*\(?\s*(%1$s\s*=\s*%2$s|%2$s\s*=\s*%1$s)\s*\)?\s*$',
      propietario, identidad
    );

    IF to_regclass('public.' || t) IS NULL THEN
      RAISE EXCEPTION 'Falta la tabla public.%', t;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_class c
       WHERE c.oid = to_regclass('public.' || t) AND c.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'RLS deshabilitada en public.%', t;
    END IF;

    -- Los privilegios de columna no aparecen en has_table_privilege. Comprobar
    -- ambos niveles, incluidos los permisos efectivos heredados por anon.
    IF has_table_privilege('anon', 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE')
       OR has_any_column_privilege('anon', 'public.' || t, 'SELECT,INSERT,UPDATE') THEN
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
         AND coalesce(p.qual, '') !~* acota THEN
        RAISE EXCEPTION 'La política % de public.% no acota el propietario en USING para %: se esperaba una igualdad entre % y auth.uid()', p.policyname, t, p.cmd, propietario;
      END IF;

      -- INSERT no admite USING: el alcance de las filas nuevas es WITH CHECK.
      IF p.cmd = 'INSERT' AND coalesce(p.with_check, '') !~* acota THEN
        RAISE EXCEPTION 'La política % de public.% no acota el propietario en WITH CHECK para INSERT', p.policyname, t;
      END IF;

      IF p.cmd IN ('UPDATE', 'ALL')
         AND coalesce(p.with_check, '') <> ''
         AND p.with_check !~* acota THEN
        RAISE EXCEPTION 'La política % de public.% no acota el propietario en WITH CHECK para %', p.policyname, t, p.cmd;
      END IF;
    END LOOP;

    RAISE NOTICE 'public.%: RLS activa, % políticas con propietario acotado por comando, anon sin privilegios CRUD de tabla ni columna', t, n;
  END LOOP;

  PERFORM pg_catalog.set_config('search_path', ruta_busqueda, true);
END $$;
