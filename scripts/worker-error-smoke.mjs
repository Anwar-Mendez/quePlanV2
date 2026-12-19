import assert from 'node:assert/strict';
import { test } from 'node:test';

const env = {
  SUPABASE_URL: 'https://proyecto.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'clave-de-servicio',
};
let handler;
globalThis.Deno = {
  env: { get: (name) => env[name] },
  serve: (callback) => { handler = callback; },
};
globalThis.Supabase = {
  ai: {
    Session: class {},
  },
};

await import('../supabase/functions/generar-embedding-lugar/index.ts');

test('el worker persiste el error de base como database y registra el estado HTTP', async (t) => {
  const logs = [];
  t.mock.method(console, 'error', (...args) => { logs.push(args); });
  t.mock.method(globalThis, 'fetch', async () => new Response('detalle interno', { status: 503 }));
  const request = new Request('https://proyecto.supabase.co/functions/v1/generar-embedding-lugar', {
    method: 'POST',
    headers: { 'x-job-token': 'a'.repeat(64) },
  });
  const response = await handler(request);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'database' });
  assert.ok(logs.some((args) => args.includes('database_503')), 'el estado HTTP debe quedar en el log');
  assert.ok(!logs.some((args) => JSON.stringify(args).includes('detalle interno')), 'no debe registrar el cuerpo de la respuesta');
});

test('el worker no registra un cuerpo no JSON como detalle de excepción', async (t) => {
  const logs = [];
  t.mock.method(console, 'error', (...args) => { logs.push(args); });
  t.mock.method(globalThis, 'fetch', async () => new Response('secreto-interno', { status: 200 }));
  const request = new Request('https://proyecto.supabase.co/functions/v1/generar-embedding-lugar', {
    method: 'POST',
    headers: { 'x-job-token': 'a'.repeat(64) },
  });
  const response = await handler(request);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'processing' });
  assert.ok(!logs.some((args) => JSON.stringify(args).includes('secreto-interno')));
});

test('el worker rechaza tokens con formato inválido sin consultar la base', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('No debe llamar'); });
  const request = new Request('https://proyecto.supabase.co/functions/v1/generar-embedding-lugar', {
    method: 'POST',
    headers: { 'x-job-token': 'no-es-un-token' },
  });
  const response = await handler(request);
  assert.equal(response.status, 401);
  assert.equal(fetchMock.mock.callCount(), 0);
});
