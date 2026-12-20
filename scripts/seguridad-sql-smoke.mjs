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
const atomicQuota = await file("supabase/migrations/20261210195743_asegurar_reserva_atomica_cuotas.sql");
const retryQuota = await file("supabase/migrations/20261210211500_informar_reintento_cuota_hibrida.sql");
const compensacion = await file("supabase/migrations/20261219120000_compensar_cuota_hibrida.sql");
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
    id text PRIMARY KEY, name text, public boolean NOT NULL DEFAULT false,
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
await sql(cuotaPorCliente);
await sql(atomicQuota);
await sql(retryQuota);
await sql(compensacion);

test("la migración de cuota corta en 6 solicitudes por minuto y cliente", async () => {
  await sql("BEGIN");
  try {
    let concedidas = 0;
    for (let intento = 0; intento < 8; intento += 1) {
      const fila = await one(`SELECT public.reservar_busqueda_hibrida_cliente('${clienteA}') AS ok`);
      if (fila.ok) concedidas += 1;
    }
    assert.equal(concedidas, 6);
    await sql("COMMIT");
  } catch (error) {
    await sql("ROLLBACK");
    throw error;
  }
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
  const reserva = await one(`SELECT * FROM public.reservar_busqueda_hibrida_detallada('${atrasado}')`);
  assert.equal(reserva.demora, 0);
  // La ventana del cliente devuelta debe ser la vigente que se incrementó.
  assert.ok(new Date(reserva.cliente_minuto).getTime() > Date.now() + 60000);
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
           has_function_privilege(r.rolname, 'public.liberar_busqueda_hibrida_cliente(text,timestamptz,date,timestamptz,date,boolean)', 'EXECUTE') AS liberar,
           has_table_privilege(r.rolname, 'public.cuota_busqueda_cliente', 'SELECT') AS sel
      FROM (VALUES ('anon'), ('authenticated'), ('service_role')) AS r(rolname)`);
  const roles = Object.fromEntries(filas.map((fila) => [fila.rolname, fila]));
  assert.equal(roles.anon.exec, false);
  assert.equal(roles.authenticated.exec, false);
  assert.equal(roles.anon.liberar, false);
  assert.equal(roles.authenticated.liberar, false);
  assert.equal(roles.service_role.liberar, true);
  assert.equal(roles.anon.sel, false);
  assert.equal(roles.service_role.exec, true);
  assert.equal(roles.service_role.sel, true);
});

test("la compensación devuelve la reserva cobrada sin dejar contadores en cero", async () => {
  await sql("BEGIN");
  try {
    await sql(`DELETE FROM public.cuota_busqueda_cliente;
      DELETE FROM public.cuota_busqueda_hibrida;
      INSERT INTO public.cuota_busqueda_hibrida
      VALUES (true, date_trunc('minute', now()), (now() AT TIME ZONE 'UTC')::date, 10, 100);
      INSERT INTO public.cuota_busqueda_cliente
      VALUES ('${clienteA}', date_trunc('minute', now()), (now() AT TIME ZONE 'UTC')::date, 2, 20);`);

    const reserva = await one(`SELECT * FROM public.reservar_busqueda_hibrida_detallada('${clienteA}')`);
    assert.equal(reserva.demora, 0);

    const liberado = await one(`SELECT public.liberar_busqueda_hibrida_cliente(
      '${clienteA}',
      (SELECT minuto FROM public.cuota_busqueda_hibrida WHERE id),
      (SELECT dia FROM public.cuota_busqueda_hibrida WHERE id),
      (SELECT minuto FROM public.cuota_busqueda_cliente WHERE cliente_hash = '${clienteA}'),
      (SELECT dia FROM public.cuota_busqueda_cliente WHERE cliente_hash = '${clienteA}')
    ) AS ok`);
    assert.equal(liberado.ok, true);
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_hibrida"), {
      solicitudes_minuto: 10, solicitudes_dia: 100,
    });
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_cliente"), {
      solicitudes_minuto: 2, solicitudes_dia: 20,
    });
  } finally {
    await sql("ROLLBACK");
  }
});

test("la devolución descuenta el día aunque el minuto ya haya cambiado", async () => {
  await sql("BEGIN");
  try {
    await sql(`DELETE FROM public.cuota_busqueda_cliente;
      DELETE FROM public.cuota_busqueda_hibrida;
      INSERT INTO public.cuota_busqueda_hibrida
      VALUES (true, date_trunc('minute', now()), (now() AT TIME ZONE 'UTC')::date, 5, 50);`);

    // El minuto cobrado ya pasó, pero el día UTC sigue vigente.
    const liberado = await one(`SELECT public.liberar_busqueda_hibrida_cliente(
      NULL,
      date_trunc('minute', now()) - interval '3 minutes',
      (now() AT TIME ZONE 'UTC')::date,
      NULL, NULL
    ) AS ok`);
    assert.equal(liberado.ok, true);
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_hibrida"), {
      solicitudes_minuto: 5, solicitudes_dia: 49,
    });
  } finally {
    await sql("ROLLBACK");
  }
});

test("la devolución descuenta el minuto aunque el día haya cambiado", async () => {
  await sql("BEGIN");
  try {
    await sql(`DELETE FROM public.cuota_busqueda_cliente;
      DELETE FROM public.cuota_busqueda_hibrida;
      INSERT INTO public.cuota_busqueda_hibrida
      VALUES (true, date_trunc('minute', now()), (now() AT TIME ZONE 'UTC')::date, 5, 50);`);

    // Medianoche UTC: el día cobrado ya terminó, el minuto sigue siendo el mismo.
    const liberado = await one(`SELECT public.liberar_busqueda_hibrida_cliente(
      NULL,
      date_trunc('minute', now()),
      (now() AT TIME ZONE 'UTC')::date - 1,
      NULL, NULL
    ) AS ok`);
    assert.equal(liberado.ok, true);
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_hibrida"), {
      solicitudes_minuto: 4, solicitudes_dia: 50,
    });
  } finally {
    await sql("ROLLBACK");
  }
});

test("conservar el cargo global no impide devolver la reserva del cliente", async () => {
  await sql("BEGIN");
  try {
    await sql(`DELETE FROM public.cuota_busqueda_cliente;
      DELETE FROM public.cuota_busqueda_hibrida;
      INSERT INTO public.cuota_busqueda_hibrida
      VALUES (true, date_trunc('minute', now()), (now() AT TIME ZONE 'UTC')::date, 5, 50);
      INSERT INTO public.cuota_busqueda_cliente
      VALUES ('${clienteA}', date_trunc('minute', now()), (now() AT TIME ZONE 'UTC')::date, 2, 20);`);

    // La inferencia ya se ejecutó: el cargo global cuenta el trabajo iniciado.
    const liberado = await one(`SELECT public.liberar_busqueda_hibrida_cliente(
      '${clienteA}',
      date_trunc('minute', now()),
      (now() AT TIME ZONE 'UTC')::date,
      date_trunc('minute', now()),
      (now() AT TIME ZONE 'UTC')::date,
      false
    ) AS ok`);
    assert.equal(liberado.ok, true);
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_hibrida"), {
      solicitudes_minuto: 5, solicitudes_dia: 50,
    });
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_cliente"), {
      solicitudes_minuto: 1, solicitudes_dia: 19,
    });
  } finally {
    await sql("ROLLBACK");
  }
});

test("la compensación no descuenta una ventana distinta de la cobrada", async () => {
  await sql("BEGIN");
  try {
    await sql(`DELETE FROM public.cuota_busqueda_cliente;
      DELETE FROM public.cuota_busqueda_hibrida;
      INSERT INTO public.cuota_busqueda_hibrida
      VALUES (true, date_trunc('minute', now()), (now() AT TIME ZONE 'UTC')::date, 2, 2);
      INSERT INTO public.cuota_busqueda_cliente
      VALUES ('${clienteA}', date_trunc('minute', now()), (now() AT TIME ZONE 'UTC')::date, 2, 2);`);

    // La ventana global es de hace 5 minutos y el día anterior; la del cliente sigue vigente.
    const parcial = await one(`SELECT public.liberar_busqueda_hibrida_cliente(
      '${clienteA}',
      date_trunc('minute', now()) - interval '5 minutes',
      (now() AT TIME ZONE 'UTC')::date - 1,
      date_trunc('minute', now()),
      (now() AT TIME ZONE 'UTC')::date
    ) AS ok`);
    assert.equal(parcial.ok, true, 'solo debe devolver la ventana del cliente');
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_hibrida"), {
      solicitudes_minuto: 2, solicitudes_dia: 2,
    });
    assert.deepEqual(await one("SELECT solicitudes_minuto FROM public.cuota_busqueda_cliente"), {
      solicitudes_minuto: 1,
    });

    const ninguna = await one(`SELECT public.liberar_busqueda_hibrida_cliente(
      '${clienteA}',
      date_trunc('minute', now()) - interval '5 minutes',
      (now() AT TIME ZONE 'UTC')::date - 1,
      date_trunc('minute', now()) - interval '5 minutes',
      (now() AT TIME ZONE 'UTC')::date - 1
    ) AS ok`);
    assert.equal(ninguna.ok, false);
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_hibrida"), {
      solicitudes_minuto: 2, solicitudes_dia: 2,
    });
  } finally {
    await sql("ROLLBACK");
  }
});

test("la reserva atómica conserva los límites de ambas cuotas", async (t) => {
  t.beforeEach(async () => {
    await sql(`BEGIN;
      DELETE FROM public.cuota_busqueda_cliente;
      DELETE FROM public.cuota_busqueda_hibrida;
      INSERT INTO public.cuota_busqueda_hibrida
      VALUES (true, date_trunc('minute', now()), (now() AT TIME ZONE 'UTC')::date, 10, 100);
      INSERT INTO public.cuota_busqueda_cliente
      VALUES ('${clienteA}', date_trunc('minute', now()), (now() AT TIME ZONE 'UTC')::date, 2, 20);
    `);
  });
  t.afterEach(async () => { await sql("ROLLBACK"); });

  await t.test("un rechazo global conserva las filas y los contadores por cliente", async () => {
    await sql(`UPDATE public.cuota_busqueda_hibrida SET solicitudes_minuto = 30;
      INSERT INTO public.cuota_busqueda_cliente
      VALUES ('${"c".repeat(64)}', now(), (now() AT TIME ZONE 'UTC')::date - 5, 1, 1)`);
    const before = await sql("SELECT * FROM public.cuota_busqueda_cliente ORDER BY cliente_hash");
    for (const client of [clienteA, clienteB]) {
      const result = await one(`SELECT public.reservar_busqueda_hibrida_cliente('${client}') AS ok`);
      assert.equal(result.ok, false);
    }
    assert.deepEqual(await sql("SELECT * FROM public.cuota_busqueda_cliente ORDER BY cliente_hash"), before);
  });

  await t.test("un rechazo por cliente conserva los dos presupuestos", async () => {
    await sql("UPDATE public.cuota_busqueda_cliente SET solicitudes_dia = 60");
    const result = await one(`SELECT public.reservar_busqueda_hibrida_cliente('${clienteA}') AS ok`);
    assert.equal(result.ok, false);
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_hibrida"), {
      solicitudes_minuto: 10, solicitudes_dia: 100,
    });
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_cliente"), {
      solicitudes_minuto: 2, solicitudes_dia: 60,
    });
  });

  await t.test("una reserva concedida incrementa ambos contadores una vez", async () => {
    const result = await one(`SELECT public.reservar_busqueda_hibrida_cliente('${clienteA}') AS ok`);
    assert.equal(result.ok, true);
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_hibrida"), {
      solicitudes_minuto: 11, solicitudes_dia: 101,
    });
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_cliente"), {
      solicitudes_minuto: 3, solicitudes_dia: 21,
    });
  });

  await t.test("RPC de reintento concede y reserva una sola vez", async () => {
    const result = await one(`SELECT public.reservar_busqueda_hibrida_con_reintento('${clienteA}') AS segundos`);
    assert.equal(result.segundos, 0);
    assert.equal((await one("SELECT solicitudes_minuto FROM public.cuota_busqueda_hibrida")).solicitudes_minuto, 11);
    assert.equal((await one("SELECT solicitudes_minuto FROM public.cuota_busqueda_cliente")).solicitudes_minuto, 3);
  });

  await t.test("cuota corta devuelve segundos hasta el siguiente minuto sin consumir cuota", async () => {
    await sql("UPDATE public.cuota_busqueda_cliente SET solicitudes_minuto = 6");
    const result = await one(`SELECT public.reservar_busqueda_hibrida_con_reintento('${clienteA}') AS segundos`);
    assert.ok(result.segundos >= 1 && result.segundos <= 60);
    assert.equal((await one("SELECT solicitudes_minuto FROM public.cuota_busqueda_hibrida")).solicitudes_minuto, 10);
    assert.equal((await one("SELECT solicitudes_minuto FROM public.cuota_busqueda_cliente")).solicitudes_minuto, 6);
  });

  await t.test("cuota diaria del cliente espera hasta medianoche UTC aunque la global tenga capacidad", async () => {
    await sql("UPDATE public.cuota_busqueda_cliente SET solicitudes_dia = 60");
    const expected = await one("SELECT ceil(extract(epoch FROM ((((now() AT TIME ZONE 'UTC')::date + 1)::timestamp AT TIME ZONE 'UTC') - now())))::int AS segundos");
    const result = await one(`SELECT public.reservar_busqueda_hibrida_con_reintento('${clienteA}') AS segundos`);
    assert.equal(result.segundos, expected.segundos);
    assert.equal((await one("SELECT solicitudes_dia FROM public.cuota_busqueda_hibrida")).solicitudes_dia, 100);
  });

  await t.test("cuota global diaria prevalece sobre cuota corta, incluso sin cliente", async () => {
    await sql("UPDATE public.cuota_busqueda_hibrida SET solicitudes_dia = 500; UPDATE public.cuota_busqueda_cliente SET solicitudes_minuto = 6");
    const expected = await one("SELECT ceil(extract(epoch FROM ((((now() AT TIME ZONE 'UTC')::date + 1)::timestamp AT TIME ZONE 'UTC') - now())))::int AS segundos");
    for (const input of ["NULL", `'${clienteA}'`]) {
      const result = await one(`SELECT public.reservar_busqueda_hibrida_con_reintento(${input}) AS segundos`);
      assert.equal(result.segundos, expected.segundos);
    }
    assert.equal((await one("SELECT solicitudes_dia FROM public.cuota_busqueda_hibrida")).solicitudes_dia, 500);
  });

  await t.test("solo service_role ejecuta la RPC de reintento", async () => {
    const result = await one("SELECT has_function_privilege('anon', 'public.reservar_busqueda_hibrida_con_reintento(text)', 'EXECUTE') AS anon, has_function_privilege('authenticated', 'public.reservar_busqueda_hibrida_con_reintento(text)', 'EXECUTE') AS authenticated, has_function_privilege('service_role', 'public.reservar_busqueda_hibrida_con_reintento(text)', 'EXECUTE') AS service_role");
    assert.deepEqual(result, { anon: false, authenticated: false, service_role: true });
  });

  await t.test("una reserva global atrasada mantiene el minuto y el día más recientes", async () => {
    await sql(`UPDATE public.cuota_busqueda_hibrida
      SET minuto = minuto + interval '1 day', dia = dia + 1, solicitudes_minuto = 29, solicitudes_dia = 499`);
    const windows = await one("SELECT minuto, dia FROM public.cuota_busqueda_hibrida");
    assert.equal((await one("SELECT public.reservar_busqueda_hibrida() AS ok")).ok, true);
    assert.equal((await one("SELECT public.reservar_busqueda_hibrida() AS ok")).ok, false);
    assert.deepEqual(await one("SELECT minuto, dia, solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_hibrida"), {
      ...windows, solicitudes_minuto: 30, solicitudes_dia: 500,
    });
  });

  await t.test("la cuota global reinicia sus contadores al avanzar la ventana", async () => {
    await sql("UPDATE public.cuota_busqueda_hibrida SET minuto = minuto - interval '1 day', dia = dia - 1");
    assert.equal((await one("SELECT public.reservar_busqueda_hibrida() AS ok")).ok, true);
    assert.deepEqual(await one("SELECT solicitudes_minuto, solicitudes_dia FROM public.cuota_busqueda_hibrida"), {
      solicitudes_minuto: 1, solicitudes_dia: 1,
    });
  });
});

await sql(`
  CREATE TABLE public.perfiles (
    id uuid PRIMARY KEY
  );
  CREATE TABLE public.favoritos (
    usuario_id uuid REFERENCES public.perfiles(id), lugar_id uuid
  );
  ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.favoritos ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON public.perfiles, public.favoritos FROM anon;
  CREATE POLICY perfiles_propietario ON public.perfiles FOR ALL TO authenticated
    USING (id = auth.uid()) WITH CHECK (id = auth.uid());
  CREATE POLICY favoritos_propietario ON public.favoritos FOR ALL TO authenticated
    USING (usuario_id = auth.uid());
`);

test("la verificación de cuentas acepta aislamiento por propietario", async () => {
  await sql(verificarCuentas);
});

test("la verificación de cuentas detecta privilegios CRUD de tabla y de columna", async (t) => {
  for (const [tabla, columna] of [["perfiles", "id"], ["favoritos", "usuario_id"]]) {
    for (const permiso of ["SELECT", "INSERT", "UPDATE"]) {
      await t.test(`${tabla}: ${permiso} de columna sin permiso de tabla`, async () => {
        await sql("BEGIN");
        try {
          await sql(`GRANT ${permiso} (${columna}) ON public.${tabla} TO anon`);
          const permisos = await one(`SELECT
            has_table_privilege('anon', 'public.${tabla}', '${permiso}') AS tabla,
            has_any_column_privilege('anon', 'public.${tabla}', '${permiso}') AS columna`);
          assert.deepEqual(permisos, { tabla: false, columna: true });
          await assert.rejects(() => sql(verificarCuentas),
            new RegExp(`anon conserva privilegios sobre public\\.${tabla}`));
        } finally {
          await sql("ROLLBACK");
        }
        await sql(verificarCuentas);
      });
    }
    await t.test(`${tabla}: DELETE de tabla`, async () => {
      await sql("BEGIN");
      try {
        await sql(`GRANT DELETE ON public.${tabla} TO anon`);
        await assert.rejects(() => sql(verificarCuentas),
          new RegExp(`anon conserva privilegios sobre public\\.${tabla}`));
      } finally {
        await sql("ROLLBACK");
      }
      await sql(verificarCuentas);
    });
  }
  await t.test("permiso de columna heredado por anon", async () => {
    await sql("BEGIN");
    try {
      await sql(`CREATE ROLE cuentas_lectura_prueba;
        GRANT cuentas_lectura_prueba TO anon;
        GRANT SELECT (id) ON public.perfiles TO cuentas_lectura_prueba`);
      const permisos = await one(`SELECT
        has_table_privilege('anon', 'public.perfiles', 'SELECT') AS tabla,
        has_any_column_privilege('anon', 'public.perfiles', 'SELECT') AS columna`);
      assert.deepEqual(permisos, { tabla: false, columna: true });
      await assert.rejects(() => sql(verificarCuentas), /anon conserva privilegios sobre public\.perfiles/);
    } finally {
      await sql("ROLLBACK");
    }
    await sql(verificarCuentas);
  });
});

test("la verificación de cuentas acepta la subconsulta escalar usada en producción", async () => {
  await sql(`CREATE POLICY perfiles_actualizar_propio ON public.perfiles FOR UPDATE TO authenticated
      USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));
    CREATE POLICY favoritos_agregar_propios ON public.favoritos FOR INSERT TO authenticated
      WITH CHECK ((SELECT auth.uid()) = usuario_id)`);
  try {
    await sql(verificarCuentas);
  } finally {
    await sql(`DROP POLICY perfiles_actualizar_propio ON public.perfiles;
      DROP POLICY favoritos_agregar_propios ON public.favoritos`);
  }
});

test("la verificación de cuentas califica auth.uid con auth en search_path", async () => {
  await sql("BEGIN READ ONLY; SET LOCAL search_path TO public, auth");
  try {
    await sql(verificarCuentas);
    assert.equal((await one("SHOW search_path")).search_path, "public, auth");
  } finally {
    await sql("ROLLBACK");
  }
});

test("la verificación de cuentas rechaza predicados que amplían el acceso", async (t) => {
  for (const [caso, predicado] of [
    ["disyunción", "usuario_id = auth.uid() OR true"],
    ["desigualdad", "usuario_id <> auth.uid()"],
    ["otra columna", "lugar_id = auth.uid()"],
  ]) {
    await t.test(caso, async () => {
      await sql(`CREATE POLICY favoritos_ampliado ON public.favoritos FOR SELECT TO authenticated USING (${predicado})`);
      try {
        await assert.rejects(() => sql(verificarCuentas), /favoritos_ampliado.*no acota el propietario en USING/);
      } finally {
        await sql("DROP POLICY favoritos_ampliado ON public.favoritos");
      }
    });
  }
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
    USING (true) WITH CHECK (usuario_id = auth.uid())`);
  await assert.rejects(() => sql(verificarCuentas), /no acota el propietario en USING/);
  await sql("DROP POLICY favoritos_ampliado ON public.favoritos");
});

test("la verificación de cuentas rechaza un INSERT sin propietario y acepta el correcto", async () => {
  await sql("CREATE POLICY favoritos_alta ON public.favoritos FOR INSERT TO authenticated WITH CHECK (true)");
  await assert.rejects(() => sql(verificarCuentas), /no acota el propietario en WITH CHECK para INSERT/);
  await sql("DROP POLICY favoritos_alta ON public.favoritos");
  await sql(`CREATE POLICY favoritos_alta ON public.favoritos FOR INSERT TO authenticated
    WITH CHECK (usuario_id = auth.uid())`);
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
      INSERT INTO public.perfiles (id) VALUES ('${usuarioA}')`);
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

test("la migración del bucket lo crea si falta y vuelve a aplicar los límites", async () => {
  const asegurarBucket = await file("supabase/migrations/20261218120500_asegurar_bucket_imagenes_lugares.sql");
  await sql("DELETE FROM storage.buckets WHERE id = 'imagenes-lugares'");
  await sql(asegurarBucket);
  const bucket = await one(`SELECT public, file_size_limit, allowed_mime_types
    FROM storage.buckets WHERE id = 'imagenes-lugares'`);
  assert.equal(bucket.public, true);
  assert.equal(Number(bucket.file_size_limit), 5242880);
  assert.deepEqual([...bucket.allowed_mime_types], ["image/jpeg", "image/png", "image/webp"]);
  await sql(verificarBucket);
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

test("la verificación del bucket rechaza cláusulas sin restricción positiva al bucket", async (t) => {
  const policies = [
    ["la igualdad negada", "FOR INSERT TO anon WITH CHECK (NOT (bucket_id = 'otros'))", "WITH CHECK"],
    ["la fila existente sin acotar", "FOR UPDATE TO authenticated USING (bucket_id IS NOT NULL) WITH CHECK (bucket_id = 'otros')", "USING"],
    ["la fila nueva sin acotar", "FOR UPDATE TO authenticated USING (bucket_id = 'otros') WITH CHECK (bucket_id IS NOT NULL)", "WITH CHECK"],
    ["la política ALL sin USING", "FOR ALL TO public WITH CHECK (bucket_id = 'otros')", "USING"],
  ];

  for (const [name, policy, clause] of policies) {
    await t.test(name, async () => {
      await sql(`CREATE POLICY objetos_alcance_inseguro ON storage.objects ${policy}`);
      try {
        await assert.rejects(() => sql(verificarBucket), new RegExp(`objetos_alcance_inseguro.*${clause}`));
      } finally {
        await sql("DROP POLICY objetos_alcance_inseguro ON storage.objects");
      }
    });
  }
});

test("la verificación del bucket acepta cláusulas acotadas a otros buckets", async () => {
  await sql(`
    CREATE POLICY objetos_mover_entre_otros ON storage.objects FOR UPDATE TO authenticated
      USING ('otros' = bucket_id) WITH CHECK (bucket_id = 'archivos');
    CREATE POLICY objetos_archivo ON storage.objects FOR ALL TO authenticated
      USING (bucket_id = 'imagenes-lugares-archivo');
  `);
  try {
    await sql(verificarBucket);
  } finally {
    await sql(`
      DROP POLICY objetos_mover_entre_otros ON storage.objects;
      DROP POLICY objetos_archivo ON storage.objects;
    `);
  }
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

test("las políticas de catálogo ocultan imágenes y relaciones de lugares inactivos", async () => {
  const catalogoActivo = await file("supabase/migrations/20261218120000_restringir_politicas_catalogo_activo.sql");
  await sql(`
    CREATE TABLE public.lugares (id uuid PRIMARY KEY, activo boolean NOT NULL);
    CREATE TABLE public.lugar_categoria (lugar_id uuid NOT NULL, categoria_id uuid NOT NULL);
    CREATE TABLE public.lugar_etiqueta (lugar_id uuid NOT NULL, etiqueta_id uuid NOT NULL);
    CREATE TABLE public.imagenes_lugar (id uuid PRIMARY KEY, lugar_id uuid NOT NULL, ruta_storage text NOT NULL);
    ALTER TABLE public.lugar_categoria ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.lugar_etiqueta ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.imagenes_lugar ENABLE ROW LEVEL SECURITY;
    CREATE POLICY lugar_categoria_publica ON public.lugar_categoria FOR SELECT TO anon, authenticated USING (true);
    CREATE POLICY lugar_etiqueta_publica ON public.lugar_etiqueta FOR SELECT TO anon, authenticated USING (true);
    CREATE POLICY imagenes_publicas ON public.imagenes_lugar FOR SELECT TO anon, authenticated USING (true);
    GRANT USAGE ON SCHEMA public TO anon;
    GRANT SELECT ON public.lugares, public.lugar_categoria, public.lugar_etiqueta, public.imagenes_lugar TO anon;
    INSERT INTO public.lugares VALUES
      ('11111111-1111-4111-8111-111111111111', true),
      ('22222222-2222-4222-8222-222222222222', false);
    INSERT INTO public.lugar_categoria VALUES
      ('11111111-1111-4111-8111-111111111111', gen_random_uuid()),
      ('22222222-2222-4222-8222-222222222222', gen_random_uuid());
    INSERT INTO public.lugar_etiqueta VALUES
      ('11111111-1111-4111-8111-111111111111', gen_random_uuid()),
      ('22222222-2222-4222-8222-222222222222', gen_random_uuid());
    INSERT INTO public.imagenes_lugar VALUES
      (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', 'activo.webp'),
      (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', 'inactivo.webp');
  `);
  const antes = await sql("SELECT policyname, qual FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('lugar_categoria', 'lugar_etiqueta', 'imagenes_lugar')");
  assert.ok(antes.every((policy) => policy.qual === "true"));
  await sql(catalogoActivo);
  try {
    await sql("SET ROLE anon");
    const visibles = await one(`SELECT
      (SELECT count(*)::int FROM public.lugar_categoria) AS categorias,
      (SELECT count(*)::int FROM public.lugar_etiqueta) AS etiquetas,
      (SELECT count(*)::int FROM public.imagenes_lugar) AS imagenes`);
    assert.deepEqual(visibles, { categorias: 1, etiquetas: 1, imagenes: 1 });
  } finally {
    await sql("RESET ROLE");
  }
});

test("la reprogramación transitoria solo actúa con una concesión vigente", async (t) => {
  // Esquema mínimo de la cola que consume 20261219121000_reintentar_trabajos_transitorios.
  const reintentosWorker = await file("supabase/migrations/20261219121000_reintentar_trabajos_transitorios.sql");
  await sql(`
    CREATE TABLE public.cola_embeddings (
      lugar_id uuid PRIMARY KEY REFERENCES public.lugares(id) ON DELETE CASCADE,
      revision uuid NOT NULL DEFAULT gen_random_uuid(),
      intentos integer NOT NULL DEFAULT 0,
      siguiente_en timestamptz NOT NULL DEFAULT now(),
      cambiado_en timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE public.trabajos_embeddings (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      lugar_id uuid NOT NULL REFERENCES public.lugares(id) ON DELETE CASCADE,
      token_hash text NOT NULL UNIQUE,
      revision_sync uuid,
      estado text NOT NULL DEFAULT 'pendiente',
      creado_en timestamptz NOT NULL DEFAULT now(),
      vence_en timestamptz NOT NULL DEFAULT (now() + interval '10 minutes'),
      terminado_en timestamptz,
      error_codigo text
    );
  `);
  await sql(reintentosWorker);

  const lugarId = "33333333-3333-4333-8333-333333333333";
  const jobId = "44444444-4444-4444-8444-444444444444";
  const preparar = (venceEn) => sql(`
    DELETE FROM public.trabajos_embeddings;
    DELETE FROM public.cola_embeddings;
    INSERT INTO public.lugares (id, activo) VALUES ('${lugarId}', true) ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.cola_embeddings (lugar_id, intentos, siguiente_en)
    VALUES ('${lugarId}', 5, now());
    INSERT INTO public.trabajos_embeddings
      (id, lugar_id, token_hash, revision_sync, estado, vence_en)
    VALUES ('${jobId}', '${lugarId}', '${"e".repeat(64)}', gen_random_uuid(), 'procesando', ${venceEn});
  `);
  const cola = () => one(`SELECT intentos, reintentos_transitorios FROM public.cola_embeddings
    WHERE lugar_id = '${lugarId}'`);

  await t.test("con lease vigente cierra el trabajo y devuelve el intento", async () => {
    await sql("BEGIN");
    try {
      await preparar("now() + interval '5 minutes'");
      const resultado = await one(`SELECT public.reprogramar_trabajo_embedding('${jobId}') AS ok`);
      assert.equal(resultado.ok, true);
      assert.deepEqual(await one(`SELECT estado, error_codigo FROM public.trabajos_embeddings WHERE id = '${jobId}'`), {
        estado: "error", error_codigo: "transient",
      });
      assert.deepEqual(await cola(), { intentos: 4, reintentos_transitorios: 1 });
    } finally {
      await sql("ROLLBACK");
    }
  });

  await t.test("con el lease vencido no cierra el trabajo ni toca la cola", async () => {
    await sql("BEGIN");
    try {
      await preparar("now() - interval '1 minute'");
      const resultado = await one(`SELECT public.reprogramar_trabajo_embedding('${jobId}') AS ok`);
      assert.equal(resultado.ok, false, "un worker sin concesión no puede reprogramar");
      assert.deepEqual(await one(`SELECT estado, error_codigo FROM public.trabajos_embeddings WHERE id = '${jobId}'`), {
        estado: "procesando", error_codigo: null,
      });
      assert.deepEqual(await cola(), { intentos: 5, reintentos_transitorios: 0 });
    } finally {
      await sql("ROLLBACK");
    }
  });

  await t.test("no devuelve intentos si el lease vence mientras espera el lock", async () => {
    // now() congela el inicio de la transacción: la espera debe medirse con el
    // reloj real, no con el instante en que empezó la transacción.
    await sql("BEGIN");
    try {
      await preparar("now() + interval '2 seconds'");
      await sql("SELECT pg_sleep(2.5)");
      const resultado = await one(`SELECT public.reprogramar_trabajo_embedding('${jobId}') AS ok`);
      assert.equal(resultado.ok, false, "el lease ya venció en reloj real aunque now() no haya avanzado");
      assert.deepEqual(await cola(), { intentos: 5, reintentos_transitorios: 0 });
    } finally {
      await sql("ROLLBACK");
    }
  });

  await t.test("devuelve como máximo tres intentos por revisión", async () => {
    await sql("BEGIN");
    try {
      await preparar("now() + interval '5 minutes'");
      for (let intento = 0; intento < 4; intento += 1) {
        await sql(`UPDATE public.trabajos_embeddings SET estado = 'procesando',
          terminado_en = NULL, vence_en = now() + interval '5 minutes' WHERE id = '${jobId}'`);
        const resultado = await one(`SELECT public.reprogramar_trabajo_embedding('${jobId}') AS ok`);
        assert.equal(resultado.ok, true);
      }
      assert.deepEqual(await cola(), { intentos: 2, reintentos_transitorios: 4 });
    } finally {
      await sql("ROLLBACK");
    }
  });
});

test.after(async () => {
  await db.close();
});
