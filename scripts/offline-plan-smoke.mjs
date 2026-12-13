import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('Cola offline: persistencia, reconexión, reintentos y vencimiento', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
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
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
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

test('La cola vuelve a guardar el quinto resultado sin reenviarlo tras un fallo de escritura', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const now = Date.now();
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const requestId = crypto.randomUUID();
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const result = { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
  let disk = JSON.stringify({
    version: 1,
    requests: [{ requestId, filters, createdAt: now, nextAttemptAt: now, attempts: 4, status: 'pending' }],
    results: [],
  });
  let sends = 0;
  let failedWrites = 0;
  const queue = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => {
      if (JSON.parse(value).results.length > 0 && failedWrites === 0) {
        failedWrites++;
        throw new Error('Escritura temporalmente no disponible');
      }
      disk = value;
    },
    send: async () => {
      sends++;
      return result;
    },
  });
  queue.setConnected(true);
  await flush();
  assert.equal(failedWrites, 1);
  assert.equal(sends, 1);
  assert.equal(JSON.parse(disk).requests[0].status, 'sending');

  t.mock.timers.tick(60_000);
  await flush();
  assert.equal(sends, 1);
  assert.deepEqual(JSON.parse(disk).requests, []);
  assert.deepEqual(JSON.parse(disk).results[0].result, result);
  assert.equal(queue.getSnapshot().latest?.requestId, requestId);
  assert.equal(queue.getSnapshot().notice, null);
});

test('La respuesta recién recibida se guarda aunque su solicitud venza durante el envío', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { PLAN_TTL } = await vite.ssrLoadModule('/src/app/services/offline-plan-state.ts');
  const now = Date.now();
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const requestId = crypto.randomUUID();
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const result = { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
  let disk = JSON.stringify({
    version: 1,
    requests: [{
      requestId, filters, createdAt: now - PLAN_TTL + 1000,
      nextAttemptAt: now, attempts: 0, status: 'pending',
    }],
    results: [],
  });
  let finishSend;
  let sendStarted;
  const started = new Promise(resolve => { sendStarted = resolve; });
  const queue = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => { disk = value; },
    send: async () => {
      sendStarted();
      return new Promise(resolve => { finishSend = resolve; });
    },
  });

  queue.setConnected(true);
  await started;
  t.mock.timers.tick(1500);
  finishSend(result);
  await flush();
  await flush();

  const persisted = JSON.parse(disk);
  assert.deepEqual(persisted.requests, []);
  assert.equal(persisted.results[0].requestId, requestId);
  assert.deepEqual(persisted.results[0].result, result);
  assert.equal(queue.getSnapshot().latest?.requestId, requestId);
});

test('La respuesta se conserva si el reloj retrocede y falla su primera escritura', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const now = Date.parse('2026-12-11T12:00:00Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const result = { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
  let disk = null;
  let failedWrites = 0;
  let finishSend;
  let sendStarted;
  const started = new Promise(resolve => { sendStarted = resolve; });
  const queue = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => {
      if (JSON.parse(value).results.length > 0 && failedWrites === 0) {
        failedWrites++;
        throw new Error('Escritura temporalmente no disponible');
      }
      disk = value;
    },
    send: async () => {
      sendStarted();
      return new Promise(resolve => { finishSend = resolve; });
    },
  });

  await queue.submit(filters);
  queue.setConnected(true);
  await started;
  t.mock.timers.setTime(now + 1000);
  finishSend(result);
  await Promise.resolve();
  t.mock.timers.setTime(now);
  await flush();
  await flush();

  assert.equal(failedWrites, 1);
  assert.equal(JSON.parse(disk).requests[0].status, 'sending');
  t.mock.timers.tick(60_000);
  await flush();
  await flush();

  const persisted = JSON.parse(disk);
  assert.deepEqual(persisted.requests, []);
  assert.deepEqual(persisted.results[0].result, result);
  assert.equal(persisted.results[0].createdAt, now);
  assert.equal(queue.getSnapshot().latest?.result, result);
});

test('El reintento de una entrega conserva cambios guardados por otra pestaña', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const now = Date.parse('2026-12-12T12:00:00Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const requestId = crypto.randomUUID();
  const peerRequestId = crypto.randomUUID();
  const peerResultId = crypto.randomUUID();
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const peerFilters = { audience: 'residente', company: 'solo', intention: 'explorar' };
  const result = { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
  let disk = JSON.stringify({
    version: 1,
    requests: [{ requestId, filters, createdAt: now, nextAttemptAt: now, attempts: 0, status: 'pending' }],
    results: [],
  });
  let failedWrites = 0;
  const queue = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => {
      if (JSON.parse(value).results.length > 0 && failedWrites === 0) {
        failedWrites++;
        throw new Error('Escritura temporalmente no disponible');
      }
      disk = value;
    },
    send: async () => result,
  });

  queue.setConnected(true);
  await flush();
  assert.equal(failedWrites, 1);

  const peerState = JSON.parse(disk);
  peerState.requests.push({
    requestId: peerRequestId, filters: peerFilters, createdAt: now,
    nextAttemptAt: now + 120_000, attempts: 0, status: 'pending',
  });
  peerState.results.push({ requestId: peerResultId, filters: peerFilters, result, createdAt: now });
  disk = JSON.stringify(peerState);

  t.mock.timers.tick(60_000);
  await flush();
  await flush();

  const persisted = JSON.parse(disk);
  assert.deepEqual(persisted.requests.map(request => request.requestId), [peerRequestId]);
  assert.deepEqual(persisted.results.map(saved => saved.requestId), [requestId, peerResultId]);
  assert.equal(queue.getSnapshot().latest?.requestId, requestId);
});
