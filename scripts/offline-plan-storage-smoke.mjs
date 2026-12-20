import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { chromium } from 'playwright';

const base = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const legacyKey = 'CapacitorStorage.queplan.offline-plans.v1';
const currentKey = 'CapacitorStorage.queplan.offline-plans.v2';
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {});
after(() => browser.close());

test('La cola migra de la clave v1 a v2 y ignora escrituras del lector anterior', async t => {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  t.after(() => page.close());
  const filters = { audience: 'turista', company: 'pareja', intention: 'comer-conversar', maxBudget: 500 };
  const requestId = crypto.randomUUID();
  const now = Date.now();
  const legacy = JSON.stringify({ version: 1, nextSequence: 1, results: [], requests: [{
    requestId, sequence: 1, createdAt: now, nextAttemptAt: now, attempts: 0, status: 'pending', filters,
  }] });
  await page.addInitScript(([oldKey, oldValue, preferencesKey, preferences]) => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    if (sessionStorage.getItem('offline-storage-seeded')) return;
    sessionStorage.setItem('offline-storage-seeded', '1');
    localStorage.setItem(oldKey, oldValue);
    localStorage.setItem(preferencesKey, preferences);
  }, [legacyKey, legacy, 'queplan-plan-preferences-v2', JSON.stringify(filters)]);
  await page.route('**/rest/v1/**', route => route.fulfill({ json: [] }));
  await page.route('**/functions/v1/buscar-lugares-hibrido', route => route.fulfill({ json: {
    version_ranking: 2, modo: 'vacio', motivo_fallback: null, resultados: [],
  } }));

  await page.goto(base + '/plan');
  const pending = page.getByText('Solicitud guardada. Se enviará cuando vuelva la conexión.');
  await pending.waitFor();
  const migrated = await page.evaluate(([oldKey, newKey]) => ({
    old: localStorage.getItem(oldKey), current: localStorage.getItem(newKey),
  }), [legacyKey, currentKey]);
  assert.equal(migrated.old, null, 'la clave anterior debe retirarse tras migrar');
  assert.ok(migrated.current, 'la cola debe persistir en la clave versionada nueva');
  assert.ok(JSON.parse(migrated.current).requests.some(request => request.requestId === requestId));

  // Una pestaña con la versión anterior solo puede escribir su propia clave vieja.
  await page.evaluate(([oldKey]) => localStorage.setItem(oldKey,
    JSON.stringify({ version: 1, nextSequence: 0, requests: [], results: [] })), [legacyKey]);
  await page.reload();
  await pending.waitFor();
  const current = await page.evaluate(key => localStorage.getItem(key), currentKey);
  assert.ok(JSON.parse(current).requests.some(request => request.requestId === requestId),
    'el lector anterior no debe borrar trabajo reconocido por la versión nueva');
});
