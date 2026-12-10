import assert from "node:assert/strict";
import test from "node:test";

const env = {
  SUPABASE_URL: "https://proyecto.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "clave-de-servicio",
  QUOTA_HASH_SALT: "sal-de-prueba",
  ALLOWED_ORIGINS: "https://queplan.app",
};
globalThis.Deno = {
  env: { get: (name) => env[name] },
  serve: () => {},
};
globalThis.Supabase = {
  ai: {
    Session: class {
      run() {
        return [];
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
  assert.equal(requireQuotaSalt("sal-de-prueba"), "sal-de-prueba");
});

test("sin sal se rechaza incluso sin dirección pública; con sal se degrada", async () => {
  // Sin cabeceras de dirección el cliente cae en la cuota global, pero la falta de
  // sal debe fallar antes de llegar a esa escritura.
  await assert.rejects(() => clientHash(request({}), ""), /QUOTA_HASH_SALT ausente/);
  await assert.rejects(() => clientHash(request({}), "   "), /QUOTA_HASH_SALT ausente/);
  assert.equal(await clientHash(request({}), "sal-de-prueba"), null);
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
