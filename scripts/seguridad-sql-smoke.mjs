import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const sql = async (query) => (await db.exec(query)).flatMap((result) => result.rows ?? []);
const one = async (query) => (await sql(query))[0];
const file = (path) => readFile(path, "utf8");

const cuotaPorCliente = await file("supabase/migrations/20261201090000_cuota_busqueda_por_cliente.sql");
const bucketImagenes = await file("supabase/migrations/20261201091000_endurecer_bucket_imagenes_lugares.sql");
const verificarCuentas = await file("supabase/scripts/verificar_politicas_cuentas.sql");
const verificarBucket = await file("supabase/scripts/verificar_bucket_imagenes.sql");

const clienteA = "a".repeat(64);
const clienteB = "b".repeat(64);

// Esquema mínimo: roles de la Data API, auth.uid() y la cuota global vigente de
// 20261130023845_busqueda_vectorial_hibrida.sql, que la nueva migración consume.
await sql(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
  CREATE SCHEMA storage;
  CREATE TABLE storage.buckets (
    id text PRIMARY KEY, public boolean NOT NULL DEFAULT false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  CREATE TABLE storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text
  );
  CREATE TABLE public.cuota_busqueda_hibrida (
    id boolean PRIMARY KEY DEFAULT true CHECK (id), minuto timestamptz NOT NULL, dia date NOT NULL,
    solicitudes_minuto integer NOT NULL, solicitudes_dia integer NOT NULL
  );
  ALTER TABLE public.cuota_busqueda_hibrida ENABLE ROW LEVEL SECURITY;
  GRANT SELECT, INSERT, UPDATE ON public.cuota_busqueda_hibrida TO service_role;
  CREATE FUNCTION public.reservar_busqueda_hibrida() RETURNS boolean
  LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
   DECLARE m timestamptz := date_trunc('minute',now()); d date := (now() AT TIME ZONE 'UTC')::date; ok boolean;
   BEGIN
    INSERT INTO public.cuota_busqueda_hibrida AS q VALUES(true,m,d,1,1)
    ON CONFLICT(id) DO UPDATE SET minuto=m,dia=d,
     solicitudes_minuto=CASE WHEN q.minuto=m THEN q.solicitudes_minuto+1 ELSE 1 END,
     solicitudes_dia=CASE WHEN q.dia=d THEN q.solicitudes_dia+1 ELSE 1 END
    WHERE (q.minuto<>m OR q.solicitudes_minuto<30) AND (q.dia<>d OR q.solicitudes_dia<500)
    RETURNING true INTO ok;
    RETURN coalesce(ok,false);
   END; $$;
  REVOKE ALL ON FUNCTION public.reservar_busqueda_hibrida() FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.reservar_busqueda_hibrida() TO service_role;
`);

test("la migración de cuota corta en 6 solicitudes por minuto y cliente", async () => {
  await sql(cuotaPorCliente);
  let concedidas = 0;
  for (let intento = 0; intento < 8; intento += 1) {
    const fila = await one(`SELECT public.reservar_busqueda_hibrida_cliente('${clienteA}') AS ok`);
    if (fila.ok) concedidas += 1;
  }
  assert.equal(concedidas, 6);
});

test("un cliente agotado no bloquea a otro ni al respaldo global", async () => {
  const otro = await one(`SELECT public.reservar_busqueda_hibrida_cliente('${clienteB}') AS ok`);
  assert.equal(otro.ok, true);
  const sinCliente = await one("SELECT public.reservar_busqueda_hibrida_cliente(NULL) AS ok");
  assert.equal(sinCliente.ok, true);
  const hashInvalido = await one(`SELECT public.reservar_busqueda_hibrida_cliente('${"z".repeat(64)}') AS ok`);
  assert.equal(hashInvalido.ok, true);
});

test("la migración purga contadores de días anteriores", async () => {
  await sql(`INSERT INTO public.cuota_busqueda_cliente
    VALUES ('${"c".repeat(64)}', now(), current_date - 5, 1, 1)`);
  await one(`SELECT public.reservar_busqueda_hibrida_cliente('${clienteB}') AS ok`);
  const viejos = await one(
    "SELECT count(*)::int AS n FROM public.cuota_busqueda_cliente WHERE dia < current_date - 1",
  );
  assert.equal(viejos.n, 0);
});

test("una reserva atrasada no retrocede la ventana ni reinicia el contador", async () => {
  const atrasado = "d".repeat(64);
  await sql(`INSERT INTO public.cuota_busqueda_cliente (cliente_hash, minuto, dia, solicitudes_minuto, solicitudes_dia)
    VALUES ('${atrasado}', date_trunc('minute', now()) + interval '5 minutes', (now() AT TIME ZONE 'UTC')::date, 5, 1)`);
  const reserva = await one(`SELECT public.reservar_busqueda_hibrida_cliente('${atrasado}') AS ok`);
  assert.equal(reserva.ok, true);
  const fila = await one(
    `SELECT minuto, solicitudes_minuto FROM public.cuota_busqueda_cliente WHERE cliente_hash = '${atrasado}'`,
  );
  assert.equal(fila.solicitudes_minuto, 6);
  assert.ok(new Date(fila.minuto).getTime() > Date.now() + 60000);
});

test("la cuota por cliente es privada y solo la usa service_role", async () => {
  const filas = await sql(`
    SELECT r.rolname,
           has_function_privilege(r.rolname, 'public.reservar_busqueda_hibrida_cliente(text)', 'EXECUTE') AS exec,
           has_table_privilege(r.rolname, 'public.cuota_busqueda_cliente', 'SELECT') AS sel
      FROM (VALUES ('anon'), ('authenticated'), ('service_role')) AS r(rolname)`);
  const roles = Object.fromEntries(filas.map((fila) => [fila.rolname, fila]));
  assert.equal(roles.anon.exec, false);
  assert.equal(roles.authenticated.exec, false);
  assert.equal(roles.anon.sel, false);
  assert.equal(roles.service_role.exec, true);
  assert.equal(roles.service_role.sel, true);
});

await sql(`
  CREATE TABLE public.perfiles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), usuario_id uuid DEFAULT auth.uid()
  );
  CREATE TABLE public.favoritos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    perfil_id uuid REFERENCES public.perfiles(id)
  );
  ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.favoritos ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON public.perfiles, public.favoritos FROM anon;
  CREATE POLICY perfiles_propietario ON public.perfiles FOR ALL TO authenticated
    USING (usuario_id = auth.uid()) WITH CHECK (usuario_id = auth.uid());
  CREATE POLICY favoritos_propietario ON public.favoritos FOR ALL TO authenticated
    USING (perfil_id IN (SELECT id FROM public.perfiles WHERE usuario_id = auth.uid()));
`);

test("la verificación de cuentas acepta aislamiento por propietario", async () => {
  await sql(verificarCuentas);
});

test("la verificación de cuentas rechaza una política sin propietario", async () => {
  await sql("CREATE POLICY favoritos_abierto ON public.favoritos FOR SELECT TO authenticated USING (true)");
  await assert.rejects(() => sql(verificarCuentas), /no acota el propietario/);
  await sql("DROP POLICY favoritos_abierto ON public.favoritos");
});

test("la verificación de cuentas rechaza mencionar auth.uid() sin compararlo", async () => {
  await sql(`CREATE POLICY favoritos_solo_sesion ON public.favoritos FOR SELECT TO authenticated
    USING (auth.uid() IS NOT NULL)`);
  await assert.rejects(() => sql(verificarCuentas), /no acota el propietario en USING/);
  await sql("DROP POLICY favoritos_solo_sesion ON public.favoritos");
});

test("la verificación de cuentas rechaza un USING abierto con WITH CHECK correcto", async () => {
  await sql(`CREATE POLICY favoritos_ampliado ON public.favoritos FOR ALL TO authenticated
    USING (true) WITH CHECK (perfil_id IN (SELECT id FROM public.perfiles WHERE usuario_id = auth.uid()))`);
  await assert.rejects(() => sql(verificarCuentas), /no acota el propietario en USING/);
  await sql("DROP POLICY favoritos_ampliado ON public.favoritos");
});

test("la verificación de cuentas rechaza un INSERT sin propietario y acepta el correcto", async () => {
  await sql("CREATE POLICY favoritos_alta ON public.favoritos FOR INSERT TO authenticated WITH CHECK (true)");
  await assert.rejects(() => sql(verificarCuentas), /no acota el propietario en WITH CHECK para INSERT/);
  await sql("DROP POLICY favoritos_alta ON public.favoritos");
  await sql(`CREATE POLICY favoritos_alta ON public.favoritos FOR INSERT TO authenticated
    WITH CHECK (perfil_id IN (SELECT id FROM public.perfiles WHERE usuario_id = auth.uid()))`);
  await sql(verificarCuentas);
  await sql("DROP POLICY favoritos_alta ON public.favoritos");
});

test("la verificación de cuentas rechaza RLS deshabilitada", async () => {
  await sql("ALTER TABLE public.favoritos DISABLE ROW LEVEL SECURITY");
  await assert.rejects(() => sql(verificarCuentas), /RLS deshabilitada/);
  await sql("ALTER TABLE public.favoritos ENABLE ROW LEVEL SECURITY");
});

// Los verificadores son comprobaciones de configuración, así que el aislamiento se
// comprueba además ejecutando consultas con el rol y el usuario de cada cliente.
await sql(`
  GRANT USAGE ON SCHEMA public TO authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.perfiles, public.favoritos TO authenticated;
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
`);

test("el aislamiento por propietario se sostiene con dos usuarios distintos", async () => {
  const usuarioA = "11111111-1111-1111-1111-111111111111";
  const usuarioB = "22222222-2222-2222-2222-222222222222";
  try {
    await sql(`SET request.jwt.claim.sub = '${usuarioA}'; SET ROLE authenticated;
      INSERT INTO public.perfiles (usuario_id) VALUES ('${usuarioA}')`);
    const propios = await one("SELECT count(*)::int AS n FROM public.perfiles");
    assert.equal(propios.n, 1);
    await sql(`SET request.jwt.claim.sub = '${usuarioB}'`);
    const ajenos = await one("SELECT count(*)::int AS n FROM public.perfiles");
    assert.equal(ajenos.n, 0);
  } finally {
    await sql("RESET ROLE");
  }
});

await sql(`
  INSERT INTO storage.buckets (id, public) VALUES ('imagenes-lugares', true);
  CREATE POLICY objetos_lectura ON storage.objects FOR SELECT TO anon USING (bucket_id = 'imagenes-lugares');
`);

test("la verificación del bucket rechaza un límite de tamaño ausente", async () => {
  await assert.rejects(() => sql(verificarBucket), /5 MB/);
});

test("la migración del bucket fija tamaño y tipos de imagen", async () => {
  await sql(bucketImagenes);
  await sql(verificarBucket);
  const bucket = await one("SELECT allowed_mime_types FROM storage.buckets WHERE id = 'imagenes-lugares'");
  assert.deepEqual([...bucket.allowed_mime_types], ["image/jpeg", "image/png", "image/webp"]);
});

test("la verificación del bucket rechaza tipos distintos de JPEG, PNG y WebP", async () => {
  await sql(`UPDATE storage.buckets SET allowed_mime_types = ARRAY['image/jpeg', 'image/svg+xml']
    WHERE id = 'imagenes-lugares'`);
  await assert.rejects(() => sql(verificarBucket), /exactamente image\/jpeg, image\/png e image\/webp/);
  await sql(`UPDATE storage.buckets SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
    WHERE id = 'imagenes-lugares'`);
});

test("la verificación del bucket rechaza escritura sin acotar el bucket", async () => {
  await sql("CREATE POLICY objetos_escritura_abierta ON storage.objects FOR INSERT TO anon WITH CHECK (true)");
  await assert.rejects(() => sql(verificarBucket), /permite escritura de clientes/);
  await sql("DROP POLICY objetos_escritura_abierta ON storage.objects");
});

test("la verificación del bucket acepta escritura acotada a otro bucket", async () => {
  await sql(`CREATE POLICY objetos_escritura_otro ON storage.objects FOR INSERT TO anon
    WITH CHECK (bucket_id = 'otros')`);
  await sql(verificarBucket);
  await sql("DROP POLICY objetos_escritura_otro ON storage.objects");
});

test("la verificación del bucket rechaza una disyunción que amplía el alcance", async () => {
  await sql(`CREATE POLICY objetos_escritura_ampliada ON storage.objects FOR INSERT TO anon
    WITH CHECK (bucket_id = 'otros' OR true)`);
  await assert.rejects(() => sql(verificarBucket), /permite escritura de clientes/);
  await sql("DROP POLICY objetos_escritura_ampliada ON storage.objects");
});

test("la verificación del bucket alcanza los roles heredados por authenticated", async () => {
  await sql("CREATE ROLE storage_writer; GRANT storage_writer TO authenticated");
  try {
    await sql(`CREATE POLICY objetos_escritura_heredada ON storage.objects FOR INSERT TO storage_writer
      WITH CHECK (true)`);
    await assert.rejects(() => sql(verificarBucket), /permite escritura de clientes/);
    await sql("DROP POLICY objetos_escritura_heredada ON storage.objects");
    await sql(`CREATE POLICY objetos_escritura_heredada ON storage.objects FOR INSERT TO storage_writer
      WITH CHECK (bucket_id = 'otros')`);
    await sql(verificarBucket);
  } finally {
    await sql("DROP POLICY IF EXISTS objetos_escritura_heredada ON storage.objects");
    await sql("DROP ROLE IF EXISTS storage_writer");
  }
});

test("la verificación del bucket rechaza escritura de clientes", async () => {
  await sql(`CREATE POLICY objetos_escritura ON storage.objects FOR INSERT TO anon
    WITH CHECK (bucket_id = 'imagenes-lugares')`);
  await assert.rejects(() => sql(verificarBucket), /permite escritura de clientes/);
});

test.after(async () => {
  await db.close();
});
