import assert from "node:assert/strict";
import test from "node:test";

const TEST_SALT = "sal-de-prueba-con-al-menos-32-caracteres";
const env = {
  SUPABASE_URL: "https://proyecto.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "clave-de-servicio",
  QUOTA_HASH_SALT: TEST_SALT,
  ALLOWED_ORIGINS: "https://queplan.app",
};
let handler;
globalThis.Deno = {
  env: { get: (name) => env[name] },
  serve: (callback) => { handler = callback; },
};
// Inferencia simulada: vector vacío o error equivalen a un fallo de inferencia.
let inferenceVector = [];
let inferenceError = null;
globalThis.Supabase = {
  ai: {
    Session: class {
      run() {
        if (inferenceError) throw inferenceError;
        return inferenceVector;
      }
    },
  },
};

const { addressGroup, clientAddress, clientHash, cors, isPublicGroup, requireQuotaSalt } = await import(
  "../supabase/functions/buscar-lugares-hibrido/index.ts"
);

const request = (headers = {}) =>
  new Request("https://proyecto.supabase.co/functions/v1/buscar-lugares-hibrido", {
    method: "POST",
    headers,
  });

test("agrupa IPv4 tal cual y descarta valores que no son direcciones", () => {
  assert.equal(addressGroup("203.0.113.9"), "203.0.113.9");
  assert.equal(addressGroup(" 198.51.100.4 "), "198.51.100.4");
  assert.equal(addressGroup("no-es-una-ip"), null);
  assert.equal(addressGroup("999.1.1.1"), null, "los octetos deben estar entre 0 y 255");
  assert.equal(addressGroup("203.0.113.009"), null, "no se admiten ceros a la izquierda ambiguos");
  assert.equal(addressGroup("203.0.113.9.1"), null);
  assert.equal(addressGroup("203.0.113"), null);
  assert.equal(addressGroup("2001:db8:1:2:3"), null);
  assert.equal(addressGroup("2001::db8::1"), null);
  assert.equal(addressGroup("2001:db8:1:2:fffff:6:7:8"), null);
  assert.equal(addressGroup(""), null);
});

test("agrupa IPv6 por prefijo /64", () => {
  assert.equal(addressGroup("2001:0DB8:0001:0002:0003:0004:0005:0006"), "2001:db8:1:2");
  assert.equal(addressGroup("2001:db8:1:2::1"), "2001:db8:1:2");
  assert.equal(addressGroup("2001:db8:1:2:ffff:ffff:ffff:ffff"), "2001:db8:1:2");
});

test("descarta direcciones que no identifican a un cliente público", () => {
  for (const privada of [
    "10.1.2.3",
    "127.0.0.1",
    "169.254.1.1",
    "172.20.0.9",
    "192.168.1.10",
    "100.64.0.7",
    "0.0.0.0",
    "239.1.1.1",
    "fc00:1::",
    "fe80::1",
    "::1",
  ]) {
    const grupo = addressGroup(privada);
    if (grupo) assert.equal(isPublicGroup(grupo), false, `${privada} debería ser no pública`);
  }
  assert.equal(isPublicGroup("203.0.113.9"), true);
  assert.equal(isPublicGroup("2001:db8:1:2"), true);
});

test("ignora una entrada inyectada a la izquierda de x-forwarded-for", () => {
  assert.equal(
    clientAddress(request({ "x-forwarded-for": "1.2.3.4, 203.0.113.9" })),
    "203.0.113.9",
    "la dirección que añade el proxy es la de la derecha",
  );
  assert.equal(
    clientAddress(request({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" })),
    "203.0.113.9",
    "los saltos privados del proxy se descartan",
  );
  assert.equal(
    clientAddress(request({ "cf-connecting-ip": "1.2.3.4", "x-forwarded-for": "203.0.113.9" })),
    "203.0.113.9",
    "una cabecera suplantada no debe imponerse al salto real",
  );
});

test("sin dirección pública se degrada a la cuota global", () => {
  assert.equal(clientAddress(request({})), null);
  assert.equal(clientAddress(request({ "x-forwarded-for": "desconocido" })), null);
  assert.equal(clientAddress(request({ "x-forwarded-for": "10.0.0.1, 192.168.0.2" })), null);
  assert.equal(clientAddress(request({ "cf-connecting-ip": "127.0.0.1" })), null);
});

test("el hash identifica al cliente sin exponer la IP", async () => {
  const hash = await clientHash(request({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }));
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(hash, await clientHash(request({ "x-forwarded-for": "203.0.113.9" })));
  assert.notEqual(hash, await clientHash(request({ "x-forwarded-for": "203.0.113.10" })));
  assert.equal(
    await clientHash(request({ "cf-connecting-ip": "203.0.113.9" })),
    hash,
    "cf-connecting-ip y x-forwarded-for deben resolver al mismo cliente",
  );
});

test("sin QUOTA_HASH_SALT no se escribe estado de cuota", () => {
  for (const vacia of ["", "   ", "\t\n"]) {
    assert.throws(() => requireQuotaSalt(vacia), /QUOTA_HASH_SALT ausente/);
  }
  for (const corta of ["sal-de-prueba", "s".repeat(31)]) {
    assert.throws(() => requireQuotaSalt(corta), /al menos 32 caracteres/);
  }
  assert.equal(requireQuotaSalt(TEST_SALT), TEST_SALT);
});

test("sin sal se rechaza incluso sin dirección pública; con sal se degrada", async () => {
  // Sin cabeceras de dirección el cliente cae en la cuota global, pero la falta de
  // sal debe fallar antes de llegar a esa escritura.
  await assert.rejects(() => clientHash(request({}), ""), /QUOTA_HASH_SALT ausente/);
  await assert.rejects(() => clientHash(request({}), "   "), /QUOTA_HASH_SALT ausente/);
  await assert.rejects(() => clientHash(request({}), "sal-de-prueba"), /al menos 32 caracteres/);
  assert.equal(await clientHash(request({}), TEST_SALT), null);
});

test("rotar el sufijo IPv6 no crea cuotas nuevas", async () => {
  const primero = await clientHash(request({ "x-forwarded-for": "2001:db8:1:2::1" }));
  const segundo = await clientHash(request({ "x-forwarded-for": "2001:db8:1:2:aaaa:bbbb:cccc:dddd" }));
  assert.equal(primero, segundo);
});

test("CORS solo autoriza orígenes de la lista", () => {
  assert.equal(
    cors(request({ origin: "https://localhost" }))["Access-Control-Allow-Origin"],
    "https://localhost",
  );
  assert.equal(
    cors(request({ origin: "capacitor://localhost" }))["Access-Control-Allow-Origin"],
    "capacitor://localhost",
  );
  assert.equal(
    cors(request({ origin: "http://127.0.0.1:4173" }))["Access-Control-Allow-Origin"],
    "http://127.0.0.1:4173",
  );
  assert.equal(
    cors(request({ origin: "https://queplan.app" }))["Access-Control-Allow-Origin"],
    "https://queplan.app",
    "ALLOWED_ORIGINS debe ampliar la lista",
  );
});

test("CORS no devuelve comodín ni autoriza orígenes ajenos", () => {
  const ajeno = cors(request({ origin: "https://sitio-ajeno.example" }));
  assert.equal(ajeno["Access-Control-Allow-Origin"], undefined);
  const sinOrigen = cors(request({}));
  assert.equal(sinOrigen["Access-Control-Allow-Origin"], undefined);
  assert.equal(sinOrigen.Vary, "Origin");
  for (const cabecera of Object.values(cors(request({ origin: "https://localhost" })))) {
    assert.notEqual(cabecera, "*");
  }
});

const searchRequest = () => new Request("https://proyecto.supabase.co/functions/v1/buscar-lugares-hibrido", {
  method: "POST",
  headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9", origin: "https://localhost" },
  body: JSON.stringify({ limit: 3 }),
});

test("429 expone la espera real de cuota, incluida la diaria", async (t) => {
  let delay = 17;
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push(String(url));
    assert.match(JSON.parse(init.body).p_cliente_hash, /^[0-9a-f]{64}$/);
    return Response.json([{
      demora: delay, minuto: null, dia: null, cliente_minuto: null, cliente_dia: null,
    }]);
  });
  for (const seconds of [17, 21600]) {
    delay = seconds;
    const response = await handler(searchRequest());
    assert.equal(response.status, 429);
    assert.equal(response.headers.get("Retry-After"), String(seconds));
    assert.equal(response.headers.get("Access-Control-Expose-Headers"), "Retry-After");
    assert.deepEqual(await response.json(), { error: "quota" });
  }
  assert.equal(calls.length, 2);
  assert.ok(calls.every(url => url.endsWith("/reservar_busqueda_hibrida_detallada")));
});

test("un fallo de inferencia se informa también cuando no hay candidatos", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).endsWith("/reservar_busqueda_hibrida_detallada"))
      return Response.json([{
        demora: 0,
        minuto: "2026-12-20T00:00:00Z",
        dia: "2026-12-20",
        cliente_minuto: "2026-12-20T00:00:00Z",
        cliente_dia: "2026-12-20",
      }]);
    return Response.json({ modo: "vacio", motivo_fallback: null, resultados: [] });
  });
  const response = await handler(new Request("https://proyecto.supabase.co/functions/v1/buscar-lugares-hibrido", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
    body: JSON.stringify({ audience: "residente", limit: 3, rankingVersion: 2 }),
  }));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.modo, "vacio");
  assert.equal(data.motivo_fallback, "inferencia_no_disponible");
  assert.deepEqual(data.resultados, []);
});

test("solo 404 permite volver a la RPC previa; error o respuesta inválida no repiten la reserva", async (t) => {
  const calls = [];
  let status = 404;
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(String(url));
    if (String(url).endsWith("/reservar_busqueda_hibrida_detallada"))
      return status === 200 ? Response.json(null) : Response.json({}, { status });
    if (String(url).endsWith("/reservar_busqueda_hibrida_con_reintento"))
      return Response.json({}, { status: 404 });
    return Response.json(false);
  });
  const legacy = await handler(searchRequest());
  assert.equal(legacy.status, 429);
  assert.equal(legacy.headers.get("Retry-After"), "60");
  assert.equal(calls.length, 3);
  assert.ok(calls[1].endsWith("/reservar_busqueda_hibrida_con_reintento"));
  assert.ok(calls[2].endsWith("/reservar_busqueda_hibrida_cliente"));
  for (const invalid of [503, 200]) {
    calls.length = 0;
    status = invalid;
    assert.equal((await handler(searchRequest())).status, 503);
    assert.equal(calls.length, 1);
  }
});

test("un despliegue mixto conserva la espera calculada por la RPC anterior", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const target = String(url);
    calls.push(target);
    if (target.endsWith("/reservar_busqueda_hibrida_detallada"))
      return Response.json({}, { status: 404 });
    if (target.endsWith("/reservar_busqueda_hibrida_con_reintento"))
      return Response.json(21600);
    return Response.json(false);
  });
  const response = await handler(searchRequest());
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "21600", "no debe fijar 60 s si la base conoce la espera");
  assert.deepEqual(await response.json(), { error: "quota" });
  assert.equal(calls.length, 2);
});

test("un fallo del catálogo devuelve las ventanas del cliente y conserva el cargo global", async (t) => {
  let released = null;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const target = String(url);
    if (target.endsWith("/reservar_busqueda_hibrida_detallada"))
      return Response.json([{
        demora: 0,
        minuto: "2026-12-20T00:01:00Z",
        dia: "2026-12-20",
        cliente_minuto: "2026-12-20T00:01:00Z",
        cliente_dia: "2026-12-20",
      }]);
    if (target.endsWith("/liberar_busqueda_hibrida_cliente")) {
      released = JSON.parse(init.body);
      return Response.json(true);
    }
    return Response.json({}, { status: 503 });
  });
  const response = await handler(searchRequest());
  assert.equal(response.status, 503);
  assert.deepEqual(released, {
    p_cliente_hash: released.p_cliente_hash,
    p_minuto: "2026-12-20T00:01:00Z",
    p_dia: "2026-12-20",
    p_cliente_minuto: "2026-12-20T00:01:00Z",
    p_cliente_dia: "2026-12-20",
    // Sin contexto no hubo inferencia, pero el RPC del catálogo sí se llamó:
    // ese trabajo iniciado sigue contando en la cuota global.
    p_devolver_global: false,
  });
  assert.match(released.p_cliente_hash, /^[0-9a-f]{64}$/);
});

test("la compensación conserva el cargo global si la inferencia ya corrió", async (t) => {
  const released = [];
  inferenceVector = new Array(384).fill(0.1);
  t.after(() => { inferenceVector = []; });
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const target = String(url);
    if (target.endsWith("/reservar_busqueda_hibrida_detallada"))
      return Response.json([{
        demora: 0,
        minuto: "2026-12-20T00:01:00Z",
        dia: "2026-12-20",
        cliente_minuto: "2026-12-20T00:01:00Z",
        cliente_dia: "2026-12-20",
      }]);
    if (target.endsWith("/liberar_busqueda_hibrida_cliente")) {
      released.push(JSON.parse(init.body));
      return Response.json(true);
    }
    return Response.json({}, { status: 503 });
  });
  const response = await handler(new Request("https://proyecto.supabase.co/functions/v1/buscar-lugares-hibrido", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
    body: JSON.stringify({ query: "café", limit: 3 }),
  }));
  assert.equal(response.status, 503);
  assert.equal(released.length, 1);
  assert.equal(released[0].p_devolver_global, false, "el trabajo iniciado debe seguir contando en la cuota global");
  assert.equal(released[0].p_cliente_dia, "2026-12-20", "el cliente sí recupera su reserva");
});

test("si la inferencia falla y el catálogo responde 503, el cargo global se conserva", async (t) => {
  const released = [];
  inferenceError = new Error("modelo no disponible");
  t.after(() => { inferenceError = null; });
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const target = String(url);
    if (target.endsWith("/reservar_busqueda_hibrida_detallada"))
      return Response.json([{
        demora: 0,
        minuto: "2026-12-20T00:01:00Z",
        dia: "2026-12-20",
        cliente_minuto: "2026-12-20T00:01:00Z",
        cliente_dia: "2026-12-20",
      }]);
    if (target.endsWith("/liberar_busqueda_hibrida_cliente")) {
      released.push(JSON.parse(init.body));
      return Response.json(true);
    }
    return Response.json({}, { status: 503 });
  });
  const response = await handler(new Request("https://proyecto.supabase.co/functions/v1/buscar-lugares-hibrido", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
    body: JSON.stringify({ query: "café", limit: 3 }),
  }));
  assert.equal(response.status, 503);
  assert.equal(released.length, 1);
  assert.equal(released[0].p_devolver_global, false,
    "la inferencia se intentó aunque fallara: el trabajo iniciado sigue contando");
});
