import assert from 'node:assert/strict';
import { build } from 'vite';

const bundle = await build({ configFile: false, logLevel: 'silent', build: { write: false,
  ssr: 'src/app/services/hybrid-search.service.ts', minify: false } });
const source = bundle[0]?.output[0].code ?? bundle.output[0].code;
const { requestHybrid, HybridSearchError } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const filters = { audience: 'residente', company: 'pareja', minBudget: 0, maxBudget: 400 };
const endpoint = 'https://example.invalid/functions/v1/buscar-lugares-hibrido';
const row = { id: '11111111-1111-4111-8111-111111111111', nombre: 'Café', descripcion: 'Café', direccion: 'Centro',
  precio_min_mxn: 0, precio_max_mxn: 100, duracion_minutos: null, horarios_texto: null, publico_objetivo: 'ambos',
  categorias: [], categorias_slugs: [], etiquetas: [], etiquetas_slugs: [], imagenes_rutas: [], latitud: null,
  longitud: null, portada_ruta: null, similitud: 0.7, score: 0.85, razones: ['Prueba'] };
const response = { version_ranking: 2, modo: 'hibrido', motivo_fallback: null, resultados: [row] };
const call = (fetcher, signal, url = 'https://example.invalid/') => requestHybrid(url, 'public-test', filters, 3, signal, fetcher);
const reject = (promise, expected) => assert.rejects(promise, error => {
  assert.ok(error instanceof HybridSearchError);
  for (const [key, value] of Object.entries(expected)) assert.equal(error[key], value, key);
  return true;
});
assert.deepEqual(await call(async (url, init) => {
  assert.equal(url, endpoint);
  assert.equal(init.method, 'POST');
  assert.deepEqual(JSON.parse(init.body), { ...filters, limit: 3, rankingVersion: 2 });
  return Response.json(response);
}), response);
// El cuerpo se construye por allowlist: propiedades ajenas al contrato no viajan.
assert.deepEqual(await requestHybrid('https://example.invalid', 'public-test',
  { ...filters, query: undefined, requestId: 'local', extra: 'no-permitido' }, 3, undefined,
  async (_, init) => {
    assert.deepEqual(JSON.parse(init.body), { ...filters, limit: 3, rankingVersion: 2 });
    return Response.json(response);
  }), response);
for (const status of [400, 401, 403, 404, 405, 413, 408, 429, 500, 503]) {
  await reject(call(async () => Response.json({}, { status, headers: { 'Retry-After': '60' } })),
    { kind: 'http', status, retryAfterMs: 60000, retryable: status === 408 || status === 429 || status >= 500 });
}
await reject(call(async () => Response.json({}, { status: 429 })),
  { kind: 'http', status: 429, retryAfterMs: null, retryable: true });
await reject(call(async () => Response.json({}, { status: 503, headers: { 'Retry-After': 'Wed, 21 Oct 2015 07:28:00 GMT' } })),
  { kind: 'http', retryAfterMs: 0 });
await reject(call(async () => { throw new TypeError('network'); }), { kind: 'network', status: null, retryable: true });
const controller = new AbortController();
controller.abort();
await reject(call(async (_, init) => { init.signal.throwIfAborted(); }, controller.signal),
  { kind: 'aborted', retryable: false });
const lateAbort = new AbortController();
await reject(requestHybrid('https://example.invalid', 'public-test', filters, 3, lateAbort.signal,
  async () => {
    lateAbort.abort();
    return Response.json(response);
  }), { kind: 'aborted', retryable: false });
// Un timeout con respuesta completa se entrega a la cola, que valida la propiedad.
const lateTimeout = new AbortController();
assert.deepEqual(await requestHybrid('https://example.invalid', 'public-test', filters, 3, lateTimeout.signal,
  async () => {
    lateTimeout.abort(new DOMException('timeout', 'TimeoutError'));
    return Response.json(response);
  }), response);
// Un timeout que impide decodificar el cuerpo conserva la clasificación reintentable.
const timeoutInvalid = new AbortController();
await reject(requestHybrid('https://example.invalid', 'public-test', filters, 3, timeoutInvalid.signal,
  async () => {
    timeoutInvalid.abort(new DOMException('timeout', 'TimeoutError'));
    return new Response('invalid json');
  }), { kind: 'timeout', retryable: true });
await reject(call(async () => { throw new DOMException('timeout', 'TimeoutError'); }),
  { kind: 'timeout', retryable: true });
await reject(requestHybrid('', 'public-test', filters, 3, undefined, async () => { throw Error('No debe llamar a fetch'); }),
  { kind: 'configuration', retryable: false });
await reject(call(async () => new Response('invalid json')), { kind: 'response', status: 200, retryable: false });
for (const invalid of [null, { ...response, resultados: [{ ...row, categorias: null }] }, { ...response, version_ranking: 1 }, { ...response, resultados: [row, row] },
  { ...response, resultados: [{ ...row, score: 2 }] }, { ...response, modo: 'catalogo' },
  { ...response, resultados: [] }, { ...response, resultados: [{ ...row, razones: null }] }]) {
  await reject(call(async () => Response.json(invalid)), { kind: 'response', status: 200, retryable: false });
}
const empty = { ...response, modo: 'vacio', resultados: [] };
assert.deepEqual(await call(async () => Response.json(empty)), empty);
const fallback = { ...response, modo: 'catalogo', motivo_fallback: 'sin_vector_consulta',
  resultados: [{ ...row, similitud: null, score: null }] };
assert.deepEqual(await call(async () => Response.json(fallback)), fallback);
console.log('Transporte híbrido: contrato V2, errores, cancelación y reintentos aprobados (sin red).');

// Un WebView que no conserva `reason` deja la señal abortada sin motivo: el
// cuerpo completo y válido debe aprovecharse en vez de perder el ranking híbrido.
const withSignal = (fetcher, signal) => requestHybrid('https://example.invalid/', 'public-test', filters, 3, signal, fetcher);
const droppedReason = { aborted: true, reason: undefined };
assert.deepEqual(await withSignal(async () => Response.json(response), droppedReason), response);
await reject(withSignal(async () => Response.json({ modo: 'hibrido' }), droppedReason),
  { kind: 'response', retryable: false });
// La cancelación explícita con motivo conocido sigue rechazándose aunque haya cuerpo.
await reject(withSignal(async () => Response.json(response),
  { aborted: true, reason: new DOMException('Cancelada', 'AbortError') }),
  { kind: 'aborted', retryable: false });
