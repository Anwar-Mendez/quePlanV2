import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { chromium } from 'playwright';

const base = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const sharedKey = 'CapacitorStorage.queplan.offline-plans.v1';
const parallelKey = 'CapacitorStorage.queplan.offline-plans.v2';
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {});
after(() => browser.close());

test('La cola comparte el documento v1 entre pestañas sin crear una clave paralela', async t => {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  t.after(() => page.close());
  const filters = { audience: 'turista', company: 'pareja', intention: 'comer-conversar', maxBudget: 500 };
  const requestId = crypto.randomUUID();
  const now = Date.now();
  const legacy = JSON.stringify({
    version: 1,
    nextSequence: 1,
    results: [],
    requests: [{ requestId, sequence: 1, createdAt: now, nextAttemptAt: now, attempts: 0, status: 'pending', filters }],
    dismissed: Array.from({ length: 51 }, () => ({ requestId: crypto.randomUUID(), dismissedAt: now })),
  });
  await page.addInitScript(([key, value, preferencesKey, preferences]) => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    if (sessionStorage.getItem('offline-storage-seeded')) return;
    sessionStorage.setItem('offline-storage-seeded', '1');
    localStorage.setItem(key, value);
    localStorage.setItem(preferencesKey, preferences);
  }, [sharedKey, legacy, 'queplan-plan-preferences-v2', JSON.stringify(filters)]);
  await page.route('**/rest/v1/**', route => route.fulfill({ json: [] }));
  await page.route('**/functions/v1/buscar-lugares-hibrido', route => route.fulfill({ json: {
    version_ranking: 2, modo: 'vacio', motivo_fallback: null, resultados: [],
  } }));

  await page.goto(base + '/plan');
  const pending = page.getByText('Solicitud guardada. Se enviará cuando vuelva la conexión.');
  await pending.waitFor();
  const initial = await page.evaluate(([key, parallel]) => ({
    shared: localStorage.getItem(key), parallel: localStorage.getItem(parallel),
  }), [sharedKey, parallelKey]);
  assert.ok(initial.shared, 'la cola debe seguir usando el documento v1 compatible');
  assert.equal(initial.parallel, null, 'no debe crearse un almacén paralelo que las pestañas no compartan');
  assert.equal(JSON.parse(initial.shared).version, 1);
  assert.equal(JSON.parse(initial.shared).dismissed.length, 51, 'las marcas vigentes se conservan sin recortarlas');

  // Otra pestaña escribe trabajo nuevo en el mismo documento; la pestaña actualizada lo adopta.
  const secondId = crypto.randomUUID();
  await page.evaluate(([key, id, createdAt]) => {
    const state = JSON.parse(localStorage.getItem(key));
    state.nextSequence = 2;
    state.requests.push({
      requestId: id, sequence: 2, createdAt, nextAttemptAt: createdAt, attempts: 0, status: 'pending',
      filters: { audience: 'residente', company: 'amigos', intention: 'explorar', maxBudget: 100 },
    });
    localStorage.setItem(key, JSON.stringify(state));
  }, [sharedKey, secondId, now + 1]);
  await page.reload();
  await pending.waitFor();
  const shared = await page.evaluate(([key, parallel]) => ({
    state: JSON.parse(localStorage.getItem(key)), parallel: localStorage.getItem(parallel),
  }), [sharedKey, parallelKey]);
  assert.ok(shared.state.requests.some(request => request.requestId === requestId));
  assert.ok(shared.state.requests.some(request => request.requestId === secondId),
    'el trabajo confirmado por otra pestaña debe seguir visible tras recargar');
  assert.equal(shared.parallel, null);
});
