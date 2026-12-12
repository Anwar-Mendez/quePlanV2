import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('Cola offline: persistencia, reconexión, reintentos y vencimiento', async t => {
  const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null, hmr: false } });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { restorePlans, PLAN_TTL } = await vite.ssrLoadModule('/src/app/services/offline-plan-state.ts');
  const { HybridSearchError } = await vite.ssrLoadModule('/src/app/services/hybrid-search.service.ts');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const filters = { audience: 'turista', company: 'solo', intention: 'explorar', maxBudget: 0 };
  const result = { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
  let disk = null;
  let attempts = 0;
  let handler = () => { throw new HybridSearchError('Cuota', 'http', 429, 75000); };
  const io = { load: async () => disk, save: async s => { disk = s; }, send: async payload => {
    attempts++;
    assert.deepEqual(JSON.parse(JSON.stringify(payload)), filters);
    return handler();
  } };
  const first = new OfflinePlanQueue(io);
  const id = await first.submit(filters);
  assert.equal(id, await first.submit({ intention: 'explorar', company: 'solo', audience: 'turista', maxBudget: 0 }));
  await assert.rejects(first.submit({ ...filters, query: 'texto privado' }));
  await assert.rejects(first.submit({ ...filters, minBudget: 1 }));
  await flush();
  assert.equal(attempts, 0);
  const queue = new OfflinePlanQueue(io);
  queue.setConnected(true);
  queue.setConnected(true);
  await flush();
  assert.equal(attempts, 1);
  assert.equal(JSON.parse(disk).requests[0].attempts, 0);
  t.mock.timers.tick(74999);
  queue.setConnected(true);
  await flush();
  assert.equal(attempts, 1);
  handler = () => result;
  t.mock.timers.tick(1);
  await flush();
  assert.equal(attempts, 2);
  assert.equal(queue.getSnapshot().latest.requestId, id);
  assert.equal(queue.getSnapshot().requests.length, 0);

  handler = () => { throw new HybridSearchError('Presupuesto inválido', 'http', 400); };
  const failed = await queue.submit(filters);
  await flush();
  assert.equal(queue.getSnapshot().requests[0].status, 'failed');
  queue.setConnected(true);
  await flush();
  assert.equal(attempts, 3);
  await queue.dismiss(failed);
  handler = () => { throw new HybridSearchError('Tiempo agotado', 'timeout'); };
  await queue.submit(filters);
  await flush();
  for (let i = 1; i < 5; i++) {
    t.mock.timers.tick(125000);
    await flush();
  }
  assert.equal(queue.getSnapshot().requests[0].attempts, 5);
  assert.equal(queue.getSnapshot().requests[0].status, 'failed');
  const interrupted = JSON.parse(disk);
  Object.assign(interrupted.requests[0], { status: 'sending', attempts: 2 });
  assert.equal(restorePlans(JSON.stringify(interrupted)).state.requests[0].status, 'pending');
  assert.equal(restorePlans(JSON.stringify(interrupted)).state.requests[0].attempts, 2);
  assert.equal(restorePlans(disk, Date.now() + PLAN_TTL).state.requests.length, 0);
  assert.equal(restorePlans(disk, Date.now() + PLAN_TTL).state.results.length, 0);
  assert.equal(restorePlans('corrupto').discarded, true);
  const brokenDisk = new OfflinePlanQueue({ ...io, load: async () => null, save: async () => { throw Error('disco'); } });
  await assert.rejects(brokenDisk.submit(filters));
  assert.equal(brokenDisk.getSnapshot().requests.length, 0);
});

test('Cuota diaria: el plan sobrevive al quinto envío y al reinicio hasta Retry-After', async t => {
  const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null, hmr: false } });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { HybridSearchError } = await vite.ssrLoadModule('/src/app/services/hybrid-search.service.ts');
  const now = Date.parse('2026-12-10T18:00:00Z');
  const delay = 6 * 60 * 60 * 1000;
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const filters = { audience: 'turista', company: 'solo', intention: 'explorar', maxBudget: 0 };
  const result = { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
  let disk = null;
  let calls = 0;
  const io = {
    load: async () => disk,
    save: async value => { disk = value; },
    send: async () => {
      if (++calls === 1) throw new HybridSearchError('Cuota diaria', 'http', 429, delay);
      return result;
    },
  };
  const first = new OfflinePlanQueue(io);
  const id = await first.submit(filters);
  await flush();
  const stored = JSON.parse(disk);
  stored.requests[0].attempts = 4;
  disk = JSON.stringify(stored);
  const queue = new OfflinePlanQueue(io);
  queue.setConnected(true);
  await flush();
  assert.equal(calls, 1);
  assert.equal(queue.getSnapshot().requests[0].status, 'pending');
  assert.equal(queue.getSnapshot().requests[0].attempts, 4);
  assert.equal(JSON.parse(disk).requests[0].nextAttemptAt, now + delay);
  queue.setConnected(false);
  await flush();
  const restarted = new OfflinePlanQueue(io);
  restarted.setConnected(true);
  await flush();
  t.mock.timers.tick(delay - 1);
  await flush();
  assert.equal(calls, 1);
  restarted.setConnected(true);
  await flush();
  assert.equal(calls, 1);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(calls, 2);
  assert.equal(restarted.getSnapshot().latest.requestId, id);
  assert.equal(restarted.getSnapshot().requests.length, 0);
});
