import assert from "node:assert/strict";
import test from "node:test";

const env = {
  SUPABASE_URL: "https://proyecto.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "clave-de-servicio",
  QUOTA_HASH_SALT: "sal-de-prueba",
};
globalThis.Deno = {
  env: { get: (name) => env[name] },
  serve: () => {},
};
globalThis.Supabase = { ai: { Session: class { run() { return []; } } } };

const { addressGroup, clientHash } = await import(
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
  assert.equal(addressGroup("::1"), "0:0:0:0");
});

test("el hash identifica al cliente sin exponer la IP", async () => {
  const hash = await clientHash(request({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }));
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(
    hash,
    await clientHash(request({ "x-forwarded-for": "203.0.113.9" })),
    "el proxy añadido por el gateway no debe cambiar el cliente",
  );
  assert.notEqual(hash, await clientHash(request({ "x-forwarded-for": "203.0.113.10" })));
  assert.equal(
    await clientHash(request({ "cf-connecting-ip": "203.0.113.9" })),
    hash,
    "cf-connecting-ip y x-forwarded-for deben resolver al mismo cliente",
  );
});

test("rotar el sufijo IPv6 no crea cuotas nuevas", async () => {
  const primero = await clientHash(request({ "cf-connecting-ip": "2001:db8:1:2::1" }));
  const segundo = await clientHash(request({ "cf-connecting-ip": "2001:db8:1:2:aaaa:bbbb:cccc:dddd" }));
  assert.equal(primero, segundo);
});

test("sin dirección utilizable se degrada a la cuota global", async () => {
  assert.equal(await clientHash(request({})), null);
  assert.equal(await clientHash(request({ "x-forwarded-for": "desconocido" })), null);
});
