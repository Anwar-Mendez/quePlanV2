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

test('el worker reprograma un fallo de inferencia sin cerrar el trabajo como error', async (t) => {
  const calls = [];
  const job = {
    id: '11111111-1111-4111-8111-111111111111',
    lugar_id: '22222222-2222-4222-8222-222222222222',
    revision_sync: '33333333-3333-4333-8333-333333333333',
  };
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? 'GET' });
    if (url.endsWith('/rpc/reclamar_trabajo_embedding_v2')) return Response.json([job]);
    if (url.endsWith('/rpc/fuente_embedding_lugar')) {
      return Response.json([{
        nombre: 'Lugar', descripcion: 'Descripción', direccion: 'Dirección',
        publico_objetivo: 'ambos', categorias: [], etiquetas: [],
      }]);
    }
    if (url.endsWith('/rpc/reprogramar_trabajo_embedding')) return Response.json(true);
    return Response.json(null);
  });
  const request = new Request('https://proyecto.supabase.co/functions/v1/generar-embedding-lugar', {
    method: 'POST',
    headers: { 'x-job-token': 'a'.repeat(64) },
  });
  const response = await handler(request);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'inference' });
  assert.ok(calls.some(({ url }) => url.endsWith('/rpc/reprogramar_trabajo_embedding')), 'debe reprogramar el trabajo');
  assert.ok(!calls.some(({ url, method }) => url.includes('/rest/v1/trabajos_embeddings') && method === 'PATCH'),
    'no debe cerrar el trabajo como error');
});

test('el worker cierra como error definitivo un texto de origen demasiado largo', async (t) => {
  const calls = [];
  const job = {
    id: '44444444-4444-4444-8444-444444444444',
    lugar_id: '55555555-5555-4555-8555-555555555555',
    revision_sync: '66666666-6666-4666-8666-666666666666',
  };
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? 'GET' });
    if (url.endsWith('/rpc/reclamar_trabajo_embedding_v2')) return Response.json([job]);
    if (url.endsWith('/rpc/fuente_embedding_lugar')) {
      return Response.json([{
        nombre: 'Lugar', descripcion: 'x'.repeat(7000), direccion: 'Dirección',
        publico_objetivo: 'ambos', categorias: [], etiquetas: [],
      }]);
    }
    return Response.json(null);
  });
  const request = new Request('https://proyecto.supabase.co/functions/v1/generar-embedding-lugar', {
    method: 'POST',
    headers: { 'x-job-token': 'a'.repeat(64) },
  });
  const response = await handler(request);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'source_too_long' });
  assert.ok(!calls.some(({ url }) => url.endsWith('/rpc/reprogramar_trabajo_embedding')), 'no debe reprogramar');
  assert.ok(calls.some(({ url, method }) => url.includes('/rest/v1/trabajos_embeddings') && method === 'PATCH'),
    'debe cerrar el trabajo como error');
});
