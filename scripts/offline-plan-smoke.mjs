import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

const createMutex = () => {
  let tail = Promise.resolve();
  return action => {
    const previous = tail;
    let release;
    tail = new Promise(resolve => { release = resolve; });
    return previous.then(async () => {
      try { return await action(); }
      finally { release(); }
    });
  };
};

const createFakeIndexedDb = () => {
  const records = new Map();
  const database = {
    onversionchange: null,
    createObjectStore() {},
    transaction() {
      if (database.failNextTransaction) {
        database.failNextTransaction = false;
        const transaction = {
          oncomplete: null, onerror: null, onabort: null,
          objectStore: () => ({ get() { return { onsuccess: null }; }, put() {}, delete() {} }),
        };
        queueMicrotask(() => transaction.onerror?.());
        return transaction;
      }
      const store = {
        get(key) {
          const request = { result: undefined, onsuccess: null };
          queueMicrotask(() => {
            request.result = records.get(key);
            request.onsuccess?.();
            queueMicrotask(() => transaction.oncomplete?.());
          });
          return request;
        },
        put(value) { records.set(value.name, { ...value }); },
        delete(key) { records.delete(key); },
      };
      const transaction = {
        oncomplete: null, onerror: null, onabort: null,
        objectStore: () => store,
      };
      return transaction;
    },
  };
  database.open = () => {
    const request = { result: undefined, onupgradeneeded: null, onsuccess: null, onerror: null };
    queueMicrotask(() => {
      request.result = database;
      request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    return request;
  };
  return database;
};

const forceIndexedDbFallback = (t, fake) => {
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const indexedDbDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  try {
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
  } catch {
    // Si el entorno no permite reemplazar navigator, se usa el respaldo nativo sin Web Locks.
  }
  Object.defineProperty(globalThis, 'indexedDB', { value: fake, configurable: true });
  t.after(() => {
    if (navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', navigatorDescriptor);
    else try { delete globalThis.navigator; } catch {}
    if (indexedDbDescriptor) Object.defineProperty(globalThis, 'indexedDB', indexedDbDescriptor);
    else try { delete globalThis.indexedDB; } catch {}
  });
};

test('Cola offline: persistencia, reconexión, reintentos y vencimiento', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { restorePlans, ATTEMPT_LEASE_MS, PLAN_TTL, MAX_ATTEMPTS } = await vite.ssrLoadModule('/src/app/services/offline-plan-state.ts');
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
  const activeFifthAttempt = JSON.parse(JSON.stringify(interrupted));
  Object.assign(activeFifthAttempt.requests[0], {
    status: 'sending', attempts: MAX_ATTEMPTS, attemptId: crypto.randomUUID(),
    leaseExpiresAt: Date.now() + ATTEMPT_LEASE_MS,
  });
  assert.equal(restorePlans(JSON.stringify(activeFifthAttempt)).state.requests[0].status, 'sending');
  assert.equal(restorePlans(JSON.stringify(activeFifthAttempt), Date.now() + ATTEMPT_LEASE_MS).state.requests[0].status, 'failed');
  const clockRollback = JSON.parse(JSON.stringify(interrupted));
  clockRollback.requests[0].createdAt = Date.now() + 60_000;
  assert.equal(restorePlans(JSON.stringify(clockRollback)).state.requests.length, 1);
  assert.equal(restorePlans(disk, Date.now() + PLAN_TTL).state.requests.length, 0);
  assert.equal(restorePlans(disk, Date.now() + PLAN_TTL).state.results.length, 0);
  assert.equal(restorePlans('corrupto').discarded, true);
  const legacySequence = restorePlans(JSON.stringify({
    version: 1,
    requests: [{ requestId: crypto.randomUUID(), filters, createdAt: Date.now(), attempts: 0,
      nextAttemptAt: Date.now(), status: 'pending' }],
    results: [{ requestId: crypto.randomUUID(), filters, result, createdAt: Date.now() - 1000 }],
  }));
  assert.ok(legacySequence.state.requests[0].sequence > legacySequence.state.results[0].sequence);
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

test('La respuesta se conserva si el reloj retrocede después de fallar la primera escritura', async t => {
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
  let failFirstWrite;
  const firstWriteFailed = new Promise(resolve => { failFirstWrite = resolve; });
  const queue = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => {
      if (JSON.parse(value).results.length > 0 && failedWrites === 0) {
        failedWrites++;
        t.mock.timers.setTime(now);
        failFirstWrite();
        throw new Error('Escritura temporalmente no disponible');
      }
      disk = value;
    },
    send: async () => { t.mock.timers.setTime(now + 1000); return result; },
  });

  await queue.submit(filters);
  queue.setConnected(true);
  await firstWriteFailed;
  await flush();
  await flush();

  assert.equal(failedWrites, 1);
  assert.equal(JSON.parse(disk).requests[0].status, 'sending');
  queue.wake();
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
    version: 1, nextSequence: 1,
    requests: [{ requestId, sequence: 1, filters, createdAt: now, nextAttemptAt: now, attempts: 0, status: 'pending' }],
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
  peerState.nextSequence = 3;
  peerState.requests.push({
    requestId: peerRequestId, sequence: 2, filters: peerFilters, createdAt: now + 30_000,
    nextAttemptAt: now + 120_000, attempts: 0, status: 'pending',
  });
  peerState.results.push({ requestId: peerResultId, sequence: 3, filters: peerFilters, result, createdAt: now + 15_000 });
  disk = JSON.stringify(peerState);

  t.mock.timers.setTime(now - 1000);
  queue.wake();
  await flush();
  await flush();

  const persisted = JSON.parse(disk);
  assert.deepEqual(persisted.requests.map(request => request.requestId), [peerRequestId]);
  assert.deepEqual(persisted.results.map(saved => saved.requestId), [requestId, peerResultId]);
  assert.equal(queue.getSnapshot().latest?.requestId, requestId);
});

test('Dos pestañas serializan las escrituras completas de la cola', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.parse('2026-12-12T12:00:00Z') });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const mutex = createMutex();
  const firstFilters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const secondFilters = { audience: 'residente', company: 'solo', intention: 'explorar' };
  let disk = null;
  let saveCount = 0;
  let markFirstSaveStarted;
  let releaseFirstSave;
  const firstSaveStarted = new Promise(resolve => { markFirstSaveStarted = resolve; });
  const firstSaveGate = new Promise(resolve => { releaseFirstSave = resolve; });
  const io = {
    load: async () => disk,
    save: async value => {
      saveCount++;
      if (saveCount === 1) {
        markFirstSaveStarted();
        await firstSaveGate;
      }
      disk = value;
    },
    send: async () => { throw new Error('No debe enviarse sin conexión.'); },
    runExclusive: mutex,
  };
  const firstTab = new OfflinePlanQueue(io);
  const secondTab = new OfflinePlanQueue(io);

  const firstSubmit = firstTab.submit(firstFilters);
  await firstSaveStarted;
  const secondSubmit = secondTab.submit(secondFilters);
  await flush();
  const savesBeforeRelease = saveCount;
  releaseFirstSave();
  await Promise.all([firstSubmit, secondSubmit]);
  await flush();

  assert.equal(savesBeforeRelease, 1);
  assert.equal(JSON.parse(disk).requests.length, 2);
  assert.deepEqual(JSON.parse(disk).requests.map(request => request.filters).sort((left, right) => left.company.localeCompare(right.company)),
    [firstFilters, secondFilters].sort((left, right) => left.company.localeCompare(right.company)));
});

test('Una entrega antigua no reemplaza un resultado posterior para los mismos filtros', async t => {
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
  const successorId = crypto.randomUUID();
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const oldResult = { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
  const newerResult = { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
  let disk = JSON.stringify({
    version: 1, nextSequence: 1,
    requests: [{ requestId, sequence: 1, filters, createdAt: now, nextAttemptAt: now, attempts: 0, status: 'pending' }],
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
    send: async () => oldResult,
  });

  queue.setConnected(true);
  await flush();
  assert.equal(failedWrites, 1);
  disk = JSON.stringify({
    version: 1, nextSequence: 2, requests: [],
    results: [{ requestId: successorId, sequence: 2, filters, result: newerResult, createdAt: now }],
  });
  queue.wake();
  await flush();
  await flush();

  const persisted = JSON.parse(disk);
  assert.deepEqual(persisted.results.map(result => result.requestId), [successorId]);
  assert.deepEqual(persisted.results[0].result, newerResult);
  assert.equal(queue.getSnapshot().latest?.requestId, successorId);
  assert.equal(queue.getSnapshot().notice, null);
});

test('Un fallo almacenado no pisa un intento posterior de la misma solicitud', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { ATTEMPT_LEASE_MS } = await vite.ssrLoadModule('/src/app/services/offline-plan-state.ts');
  const now = Date.parse('2026-12-12T12:00:00Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const requestId = crypto.randomUUID();
  const laterAttemptId = crypto.randomUUID();
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  let disk = JSON.stringify({
    version: 1, nextSequence: 1,
    requests: [{ requestId, sequence: 1, filters, createdAt: now, nextAttemptAt: now, attempts: 0, status: 'pending' }],
    results: [],
  });
  let failureWrite;
  const failedWrite = new Promise(resolve => { failureWrite = resolve; });
  let failedWrites = 0;
  const queue = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => {
      const request = JSON.parse(value).requests.find(item => item.requestId === requestId);
      if (request?.status === 'failed' && failedWrites === 0) {
        failedWrites++;
        failureWrite();
        throw new Error('Escritura temporalmente no disponible');
      }
      disk = value;
    },
    send: async () => { throw new Error('Fallo del primer intento'); },
  });

  queue.setConnected(true);
  await failedWrite;
  await flush();
  const peerState = JSON.parse(disk);
  Object.assign(peerState.requests[0], {
    status: 'sending', attempts: 2, attemptId: laterAttemptId,
    leaseExpiresAt: now + ATTEMPT_LEASE_MS,
  });
  disk = JSON.stringify(peerState);
  queue.wake();
  await flush();
  await flush();

  const persisted = JSON.parse(disk).requests[0];
  assert.equal(persisted.status, 'sending');
  assert.equal(persisted.attempts, 2);
  assert.equal(persisted.attemptId, laterAttemptId);
});

const settle = async () => {
  for (let index = 0; index < 4; index++) await new Promise(resolve => setImmediate(resolve));
};

test('La asignación de secuencias se reanuda sin desbordar enteros seguros', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { restorePlans } = await vite.ssrLoadModule('/src/app/services/offline-plan-state.ts');
  const now = Date.parse('2026-12-13T12:00:00Z');
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const raw = JSON.stringify({
    version: 1,
    nextSequence: Number.MAX_SAFE_INTEGER,
    requests: [0, 1].map(() => ({
      requestId: crypto.randomUUID(), filters, createdAt: now, nextAttemptAt: now, attempts: 0, status: 'pending',
    })),
    results: [],
  });

  const { state } = restorePlans(raw, now);
  assert.equal(state.requests.length, 2);
  for (const request of state.requests) {
    assert.ok(Number.isSafeInteger(request.sequence) && request.sequence > 0);
  }
  assert.notEqual(state.requests[0].sequence, state.requests[1].sequence);
  assert.ok(Number.isSafeInteger(state.nextSequence) && state.nextSequence > 0);
});

test('Un diferimiento por cuota sobrevive al vencimiento del lease del quinto intento', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { HybridSearchError } = await vite.ssrLoadModule('/src/app/services/hybrid-search.service.ts');
  const { ATTEMPT_LEASE_MS, MAX_ATTEMPTS } = await vite.ssrLoadModule('/src/app/services/offline-plan-state.ts');
  const now = Date.parse('2026-12-13T12:00:00Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const requestId = crypto.randomUUID();
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const delay = 6 * 60 * 60 * 1000;
  let disk = JSON.stringify({
    version: 1, nextSequence: 1,
    requests: [{
      requestId, sequence: 1, filters, createdAt: now, nextAttemptAt: now,
      attempts: MAX_ATTEMPTS - 1, status: 'pending',
    }],
    results: [],
  });
  let failedDeferralWrite = false;
  let sendingAttemptId;
  const queue = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => {
      const state = JSON.parse(value);
      const request = state.requests[0];
      if (request?.status === 'sending') sendingAttemptId = request.attemptId;
      if (!failedDeferralWrite && request?.status === 'pending' && request.attempts === MAX_ATTEMPTS - 1 &&
          request.nextAttemptAt > now && state.results.length === 0) {
        failedDeferralWrite = true;
        throw new Error('Escritura temporalmente no disponible');
      }
      disk = value;
    },
    send: async () => { throw new HybridSearchError('Cuota diaria', 'http', 429, delay); },
  });

  queue.setConnected(true);
  await settle();
  assert.equal(failedDeferralWrite, true);
  assert.ok(sendingAttemptId);
  assert.equal(JSON.parse(disk).requests[0].status, 'sending');
  assert.equal(JSON.parse(disk).requests[0].attempts, MAX_ATTEMPTS);

  t.mock.timers.setTime(now + ATTEMPT_LEASE_MS + 1);
  queue.wake();
  await settle();

  const persisted = JSON.parse(disk).requests[0];
  assert.equal(persisted.status, 'pending');
  assert.equal(persisted.attempts, MAX_ATTEMPTS - 1);
  assert.equal(persisted.attemptId, sendingAttemptId);
  assert.equal(persisted.nextAttemptAt, now + delay);
  assert.equal(queue.getSnapshot().requests[0].status, 'pending');
});

test('Un fallo almacenado no pisa el aplazamiento por cuota de un intento posterior', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { HybridSearchError } = await vite.ssrLoadModule('/src/app/services/hybrid-search.service.ts');
  const { ATTEMPT_LEASE_MS, MAX_ATTEMPTS } = await vite.ssrLoadModule('/src/app/services/offline-plan-state.ts');
  const now = Date.parse('2026-12-13T12:00:00Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const requestId = crypto.randomUUID();
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const delay = 6 * 60 * 60 * 1000;
  let disk = JSON.stringify({
    version: 1, nextSequence: 1,
    requests: [
      { requestId, sequence: 1, filters, createdAt: now, nextAttemptAt: now, attempts: 0, status: 'pending' },
    ],
    results: [],
  });
  let failedFailureWrite = false;
  const oldTab = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => {
      const state = JSON.parse(value);
      const request = state.requests[0];
      if (!failedFailureWrite && request?.status === 'pending' && request.attempts === 1 &&
          state.results.length === 0 && request.nextAttemptAt < now + 60_000) {
        failedFailureWrite = true;
        throw new Error('Escritura temporalmente no disponible');
      }
      disk = value;
    },
    send: async () => { throw new HybridSearchError('Sin red', 'network'); },
  });

  oldTab.setConnected(true);
  await settle();
  assert.equal(failedFailureWrite, true);
  assert.equal(JSON.parse(disk).requests[0].status, 'sending');

  const later = now + ATTEMPT_LEASE_MS + 1;
  t.mock.timers.setTime(later);
  const peerTab = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => { disk = value; },
    send: async () => { throw new HybridSearchError('Cuota diaria', 'http', 429, delay); },
  });
  peerTab.setConnected(true);
  await settle();
  const deferred = JSON.parse(disk).requests[0];
  assert.equal(deferred.status, 'pending');
  assert.equal(deferred.attempts, 1);
  assert.ok(deferred.attemptId);
  assert.equal(deferred.nextAttemptAt, later + delay);

  oldTab.setConnected(false);
  await settle();

  const persisted = JSON.parse(disk).requests[0];
  assert.equal(persisted.status, 'pending');
  assert.equal(persisted.attemptId, deferred.attemptId);
  assert.equal(persisted.nextAttemptAt, deferred.nextAttemptAt);
});

test('Un éxito almacenado no revive una solicitud descartada por otra pestaña', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { ATTEMPT_LEASE_MS, MAX_ATTEMPTS } = await vite.ssrLoadModule('/src/app/services/offline-plan-state.ts');
  const now = Date.parse('2026-12-13T12:00:00Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const requestId = crypto.randomUUID();
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const result = { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
  let disk = JSON.stringify({
    version: 1, nextSequence: 1,
    requests: [{
      requestId, sequence: 1, filters, createdAt: now, nextAttemptAt: now,
      attempts: MAX_ATTEMPTS - 1, status: 'pending',
    }],
    results: [],
  });
  let failedResultWrite = false;
  const oldTab = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => {
      if (!failedResultWrite && JSON.parse(value).results.length > 0) {
        failedResultWrite = true;
        throw new Error('Escritura temporalmente no disponible');
      }
      disk = value;
    },
    send: async () => result,
  });

  oldTab.setConnected(true);
  await settle();
  assert.equal(failedResultWrite, true);
  assert.equal(JSON.parse(disk).requests[0].status, 'sending');

  t.mock.timers.setTime(now + ATTEMPT_LEASE_MS + 1);
  const peerTab = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => { disk = value; },
    send: async () => result,
  });
  await peerTab.dismiss(requestId);
  await settle();
  assert.deepEqual(JSON.parse(disk).requests, []);

  oldTab.wake();
  await settle();

  const persisted = JSON.parse(disk);
  assert.deepEqual(persisted.results, []);
  assert.equal(oldTab.getSnapshot().latest, null);
  assert.equal(oldTab.getSnapshot().notice, null);
});

test('Un resultado antiguo no desaloja resultados más nuevos cuando el caché está lleno', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { MAX_REQUESTS } = await vite.ssrLoadModule('/src/app/services/offline-plan-state.ts');
  const now = Date.parse('2026-12-13T12:00:00Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const requestId = crypto.randomUUID();
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const peerFilters = { audience: 'residente', company: 'solo', intention: 'relajarse' };
  const result = { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
  let disk = JSON.stringify({
    version: 1, nextSequence: 1,
    requests: [{ requestId, sequence: 1, filters, createdAt: now, nextAttemptAt: now, attempts: 0, status: 'pending' }],
    results: [],
  });
  let failedResultWrite = false;
  const queue = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => {
      if (!failedResultWrite && JSON.parse(value).results.some(saved => saved.requestId === requestId)) {
        failedResultWrite = true;
        throw new Error('Escritura temporalmente no disponible');
      }
      disk = value;
    },
    send: async () => result,
  });

  queue.setConnected(true);
  await settle();
  assert.equal(failedResultWrite, true);

  t.mock.timers.setTime(now + 10_000);
  const peerResults = Array.from({ length: MAX_REQUESTS }, (_, index) => ({
    requestId: crypto.randomUUID(), sequence: index + 2, filters: peerFilters, result, createdAt: now + 5000,
  }));
  disk = JSON.stringify({
    version: 1, nextSequence: MAX_REQUESTS + 1, requests: [], results: peerResults,
  });
  queue.setConnected(false);
  await settle();

  const persisted = JSON.parse(disk);
  assert.equal(persisted.results.length, MAX_REQUESTS);
  assert.deepEqual(
    persisted.results.map(saved => saved.requestId).sort(),
    peerResults.map(saved => saved.requestId).sort(),
  );
  assert.ok(!persisted.results.some(saved => saved.requestId === requestId));
});

test('Un fallo síncrono al abrir IndexedDB no inutiliza el bloqueo para siempre', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const fakeIndexedDb = createFakeIndexedDb();
  const open = fakeIndexedDb.open;
  let attempts = 0;
  fakeIndexedDb.open = () => {
    attempts += 1;
    if (attempts === 1) throw new Error('SecurityError');
    return open();
  };
  forceIndexedDbFallback(t, fakeIndexedDb);
  const { withOfflinePlanLock } = await vite.ssrLoadModule('/src/app/services/offline-plan-lock.ts');

  await assert.rejects(withOfflinePlanLock(async () => 'no'), /SecurityError/);
  assert.equal(await withOfflinePlanLock(async () => 'guardado'), 'guardado');
});

test('El fallo al liberar el bloqueo de respaldo no invalida la escritura completada', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const fakeIndexedDb = createFakeIndexedDb();
  forceIndexedDbFallback(t, fakeIndexedDb);
  const { withOfflinePlanLock } = await vite.ssrLoadModule('/src/app/services/offline-plan-lock.ts');
  const warning = t.mock.method(console, 'warn', () => {});

  const result = await withOfflinePlanLock(async () => {
    fakeIndexedDb.failNextTransaction = true;
    return 'guardado';
  });

  assert.equal(result, 'guardado');
  assert.equal(warning.mock.callCount(), 1);
});

test('Un lease vencido no permite pisar el guardado de otra pestaña y conserva ambos envíos', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const fakeIndexedDb = createFakeIndexedDb();
  forceIndexedDbFallback(t, fakeIndexedDb);
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { withOfflinePlanLock } = await vite.ssrLoadModule('/src/app/services/offline-plan-lock.ts');
  const now = Date.parse('2026-12-13T12:00:00Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const firstFilters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const secondFilters = { audience: 'residente', company: 'solo', intention: 'relajarse' };
  let disk = null;
  let markOldLoadStarted;
  const oldLoadStarted = new Promise(resolve => { markOldLoadStarted = resolve; });
  let releaseOldLoad;
  const oldLoadGate = new Promise(resolve => { releaseOldLoad = resolve; });
  let firstOldLoad = true;
  const oldTab = new OfflinePlanQueue({
    load: async () => {
      if (firstOldLoad) {
        firstOldLoad = false;
        const snapshot = disk;
        markOldLoadStarted();
        await oldLoadGate;
        return snapshot;
      }
      return disk;
    },
    save: async value => { disk = value; },
    send: async () => { throw new Error('No debe enviarse sin conexión.'); },
    runExclusive: withOfflinePlanLock,
  });
  const peerTab = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => { disk = value; },
    send: async () => { throw new Error('No debe enviarse sin conexión.'); },
    runExclusive: withOfflinePlanLock,
  });

  const oldSubmission = oldTab.submit(firstFilters);
  await oldLoadStarted;
  t.mock.timers.setTime(now + 31_000);
  const peerId = await peerTab.submit(secondFilters);
  await settle();

  releaseOldLoad();
  const oldId = await oldSubmission;
  await settle();

  const persisted = JSON.parse(disk);
  assert.equal(persisted.requests.length, 2);
  assert.deepEqual(
    persisted.requests.map(request => request.requestId).sort(),
    [oldId, peerId].sort(),
  );
  assert.deepEqual(
    persisted.requests.map(request => request.filters).sort((left, right) => left.company.localeCompare(right.company)),
    [firstFilters, secondFilters].sort((left, right) => left.company.localeCompare(right.company)),
  );
});

test('La cola llena rechaza una solicitud nueva sin expulsar fallidas', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const now = Date.now();
  // La cola programa un vencimiento de 24 h por solicitud: con temporizadores
  // reales el proceso de prueba no terminaría.
  t.mock.timers.enable({ apis: ['setTimeout'], now });
  const requests = Array.from({ length: 10 }, (_, index) => ({
    requestId: crypto.randomUUID(),
    sequence: index + 1,
    createdAt: now,
    nextAttemptAt: now,
    attempts: 5,
    status: 'failed',
    error: 'La solicitud se detuvo. Puedes descartarla y volver a solicitarla.',
    filters: { audience: 'turista', company: 'solo', intention: 'explorar', maxBudget: index },
  }));
  let disk = JSON.stringify({ version: 1, nextSequence: 10, requests, results: [] });
  const queue = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => { disk = value; },
    send: async () => { throw new Error('No debe enviarse sin conexión.'); },
  });
  await assert.rejects(
    queue.submit({ audience: 'turista', company: 'solo', intention: 'explorar', maxBudget: 99 }),
    /La cola está llena/,
  );
  const persisted = JSON.parse(disk);
  assert.equal(persisted.nextSequence, 10, 'el rechazo no debe consumir una secuencia');
  assert.equal(persisted.requests.length, 10);
  assert.deepEqual(persisted.requests.map(request => request.requestId), requests.map(request => request.requestId));
  assert.ok(!persisted.requests.some(request => request.filters.maxBudget === 99));
  assert.equal(persisted.dismissed, undefined, 'el rechazo no debe crear tombstones');
});


test('La cola reintenta un aborto sin reason provocado por su propio deadline', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { HybridSearchError } = await vite.ssrLoadModule('/src/app/services/hybrid-search.service.ts');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const filters = { audience: 'turista', company: 'solo', intention: 'explorar', maxBudget: 0 };
  let disk = null;
  let sends = 0;
  const io = {
    load: async () => disk,
    save: async value => { disk = value; },
    send: async () => {
      sends += 1;
      if (sends === 1) {
        // Simula un WebView que pierde el reason: el transporte reporta "aborted".
        await new Promise(resolve => setTimeout(resolve, 60_000));
        throw new HybridSearchError('Búsqueda cancelada.', 'aborted');
      }
      return { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
    },
  };
  const queue = new OfflinePlanQueue(io);
  await queue.submit(filters);
  queue.setConnected(true);
  await flush();
  assert.equal(sends, 1);
  t.mock.timers.tick(60_000);
  for (let index = 0; index < 6; index += 1) await flush();
  assert.equal(JSON.parse(disk).requests[0]?.status, 'pending', 'no debe quedar como failed');
  t.mock.timers.tick(6_000);
  for (let index = 0; index < 6; index += 1) await flush();
  assert.equal(sends, 2);
  assert.equal(queue.getSnapshot().requests.length, 0);
  assert.ok(queue.getSnapshot().latest, 'el segundo envío debe guardar el resultado');
});

test('Un drenaje sin entregas limpia el aviso de contención y conserva otros avisos', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { OfflinePlanLockLostError } = await vite.ssrLoadModule('/src/app/services/offline-plan-lock.ts');
  const now = Date.now();
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const disk = { value: JSON.stringify({ version: 1, nextSequence: 0, requests: [], results: [] }) };
  // serialize() reintenta dos veces el lock perdido: hacen falta tres fallos
  // para que el aviso de contención llegue a la UI.
  let lockFailures = 3;
  const queue = new OfflinePlanQueue({
    load: async () => disk.value,
    save: async value => { disk.value = value; },
    send: async () => { throw new Error('No debe enviarse sin solicitudes.'); },
    runExclusive: async action => {
      if (lockFailures-- > 0) throw new OfflinePlanLockLostError();
      return action(async () => {});
    },
  });
  queue.setConnected(true);
  await settle();
  assert.equal(queue.getSnapshot().notice, 'Otra pestaña está actualizando tus planes. Se reintentará.');

  // El reintento toma el lock y drena sin ninguna entrega que guardar.
  queue.wake();
  await settle();
  assert.equal(queue.getSnapshot().notice, null, 'el aviso de contención debe quedar limpio');

  // Un aviso ajeno (caducidad) no se borra por drenar sin entregas.
  queue.report('Los datos de planes de hace más de 24 horas caducaron.');
  queue.wake();
  await settle();
  assert.equal(queue.getSnapshot().notice, 'Los datos de planes de hace más de 24 horas caducaron.');
});

test('Un dismiss repetido conserva el descarte explícito después de rechazar la cola llena', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const now = Date.now();
  t.mock.timers.enable({ apis: ['setTimeout'], now });
  const requests = Array.from({ length: 10 }, (_, index) => ({
    requestId: crypto.randomUUID(),
    sequence: index + 1,
    createdAt: now,
    nextAttemptAt: now,
    attempts: 5,
    status: 'failed',
    error: 'La solicitud se detuvo. Puedes descartarla y volver a solicitarla.',
    filters: { audience: 'turista', company: 'solo', intention: 'explorar', maxBudget: index },
  }));
  const disk = { value: JSON.stringify({ version: 1, nextSequence: 10, requests, results: [] }) };
  const queue = new OfflinePlanQueue({
    load: async () => disk.value,
    save: async value => { disk.value = value; },
    send: async () => { throw new Error('No debe enviarse sin conexión.'); },
  });
  const removed = requests[0].requestId;
  await assert.rejects(
    queue.submit({ audience: 'turista', company: 'solo', intention: 'explorar', maxBudget: 99 }),
    /La cola está llena/,
  );

  // La fallida sigue disponible para que el usuario la descarte expresamente.
  await queue.dismiss(removed);
  await queue.dismiss(removed);
  const persisted = JSON.parse(disk.value);
  assert.equal(persisted.requests.length, 9);
  assert.ok(!persisted.requests.some(request => request.filters.maxBudget === 99));
  assert.equal(persisted.dismissed.length, 1, 'repetir dismiss no debe borrar la evidencia vigente');
  assert.ok(persisted.dismissed.some(entry => entry.requestId === removed));
});

const seedFullQueue = (now, ambiguous) => Array.from({ length: 10 }, (_, index) => ({
  requestId: crypto.randomUUID(),
  sequence: index + 1,
  createdAt: now,
  nextAttemptAt: now,
  attempts: 5,
  // 'sending' con el lease vencido se restaura como fallida conservando el intento:
  // otra pestaña puede tener ya el resultado de ese envío.
  status: ambiguous ? 'sending' : 'failed',
  ...(ambiguous ? { attemptId: crypto.randomUUID(), leaseExpiresAt: now - 1000 } : { error: 'sin cupo' }),
  filters: { audience: 'turista', company: 'solo', intention: 'explorar', maxBudget: index },
}));

test('La cola llena no pierde el resultado final pendiente de otra pestaña', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { ATTEMPT_LEASE_MS, MAX_ATTEMPTS } = await vite.ssrLoadModule('/src/app/services/offline-plan-state.ts');
  const now = Date.parse('2026-12-13T12:00:00Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const requestId = crypto.randomUUID();
  const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
  const result = { modo: 'vacio', version_ranking: 2, resultados: [], motivo_fallback: null };
  const fillers = Array.from({ length: 9 }, (_, index) => ({
    requestId: crypto.randomUUID(), sequence: index + 2, createdAt: now, nextAttemptAt: now,
    attempts: MAX_ATTEMPTS, status: 'sending', attemptId: crypto.randomUUID(),
    leaseExpiresAt: now + ATTEMPT_LEASE_MS,
    filters: { audience: 'turista', company: 'solo', intention: 'explorar', maxBudget: index },
  }));
  let disk = JSON.stringify({
    version: 1, nextSequence: 10, results: [],
    requests: [{
      requestId, sequence: 1, filters, createdAt: now, nextAttemptAt: now,
      attempts: MAX_ATTEMPTS - 1, status: 'pending',
    }, ...fillers],
  });
  let failedResultWrite = false;
  const oldTab = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => {
      if (!failedResultWrite && JSON.parse(value).results.length > 0) {
        failedResultWrite = true;
        throw new Error('Escritura temporalmente no disponible');
      }
      disk = value;
    },
    send: async () => result,
  });

  oldTab.setConnected(true);
  await settle();
  assert.equal(failedResultWrite, true);
  const sending = JSON.parse(disk).requests.find(request => request.requestId === requestId);
  assert.equal(sending.status, 'sending');
  assert.equal(sending.attempts, MAX_ATTEMPTS);
  assert.ok(sending.attemptId);

  t.mock.timers.setTime(now + ATTEMPT_LEASE_MS + 1);
  // Una pestaña anterior reescribe la fallida sin lease, pero conserva attemptId.
  const predecessor = JSON.parse(disk);
  const target = predecessor.requests.find(request => request.requestId === requestId);
  Object.assign(target, {
    status: 'failed', error: 'La solicitud se detuvo. Puedes descartarla y volver a solicitarla.',
  });
  delete target.leaseExpiresAt;
  disk = JSON.stringify(predecessor);

  const updatedTab = new OfflinePlanQueue({
    load: async () => disk,
    save: async value => { disk = value; },
    send: async () => { throw new Error('No debe enviarse sin conexión.'); },
  });
  let submissionError;
  try {
    await updatedTab.submit({ audience: 'turista', company: 'solo', intention: 'explorar', maxBudget: 99 });
  } catch (error) {
    submissionError = error;
  }
  await settle();

  // La respuesta ya recibida por la primera pestaña todavía debe poder guardarse.
  oldTab.setConnected(false);
  await settle();
  const persisted = JSON.parse(disk);
  assert.deepEqual({
    rejected: submissionError instanceof Error && /La cola está llena/.test(submissionError.message),
    resultSaved: persisted.results.some(saved => saved.requestId === requestId),
    targetDismissed: persisted.dismissed?.some(entry => entry.requestId === requestId) ?? false,
  }, { rejected: true, resultSaved: true, targetDismissed: false });
});

test('Los descartes vigentes no bloquean descartes ni el reuso de un cupo libre', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const now = Date.now();
  t.mock.timers.enable({ apis: ['setTimeout'], now });
  const markerCount = 50;
  const dismissed = Array.from({ length: markerCount }, () => ({
    requestId: crypto.randomUUID(), dismissedAt: now,
  }));
  const requests = seedFullQueue(now, false);
  const disk = { value: JSON.stringify({ version: 1, nextSequence: 10, requests, results: [], dismissed }) };
  const queue = new OfflinePlanQueue({
    load: async () => disk.value,
    save: async value => { disk.value = value; },
    send: async () => { throw new Error('No debe enviarse sin conexión.'); },
  });
  const newFilters = { audience: 'turista', company: 'solo', intention: 'explorar', maxBudget: 99 };

  await assert.rejects(queue.submit(newFilters), /La cola está llena/);
  const afterReject = JSON.parse(disk.value);
  assert.equal(afterReject.requests.length, 10);
  assert.equal(afterReject.dismissed.length, markerCount, 'el rechazo conserva todas las marcas vigentes');

  await queue.dismiss(requests[1].requestId);
  const afterDismiss = JSON.parse(disk.value);
  assert.equal(afterDismiss.requests.length, 9);
  assert.equal(afterDismiss.dismissed.length, markerCount + 1, 'el descarte explícito tampoco se bloquea');
  assert.ok(afterDismiss.dismissed.some(entry => entry.requestId === requests[1].requestId));

  const id = await queue.submit(newFilters);
  const persisted = JSON.parse(disk.value);
  assert.equal(persisted.requests.length, 10);
  assert.ok(persisted.requests.some(request => request.requestId === id));
  assert.equal(persisted.dismissed.length, markerCount + 1, 'reusar el cupo no crea ni borra descartes');
});

test('El bloqueo rechaza al vencer el plazo aunque IndexedDB quede bloqueado', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const fakeIndexedDb = createFakeIndexedDb();
  // `open` bloqueado: nunca dispara onsuccess ni onerror (deleteDatabase pendiente).
  fakeIndexedDb.open = () => ({ result: undefined, onupgradeneeded: null, onsuccess: null, onerror: null });
  forceIndexedDbFallback(t, fakeIndexedDb);
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const { withOfflinePlanLock } = await vite.ssrLoadModule('/src/app/services/offline-plan-lock.ts');

  let settled = false;
  const pending = withOfflinePlanLock(async () => 'no debe ejecutarse');
  void pending.catch(() => { settled = true; });
  t.mock.timers.tick(10_000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, true, 'la adquisición debe fallar al vencer lockWaitMs, no esperar para siempre');
  await pending.catch(error => assert.equal(error.name, 'OfflinePlanLockLostError'));
});

test('La identidad del intento final sobrevive mientras caduca su lease', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const now = Date.now();
  t.mock.timers.enable({ apis: ['setTimeout'], now });
  const disk = { value: JSON.stringify({ version: 1, nextSequence: 10, requests: seedFullQueue(now, true), results: [] }) };
  const queue = new OfflinePlanQueue({
    load: async () => disk.value,
    save: async value => { disk.value = value; },
    send: async () => { throw new Error('No debe enviarse sin conexión.'); },
  });
  const filters = { audience: 'turista', company: 'solo', intention: 'explorar' };

  // Primera restauración: 'sending' con lease vencido pasa a 'failed' y se persiste.
  await assert.rejects(queue.submit({ ...filters, maxBudget: 1 }), /La cola está llena/);
  const afterFirst = JSON.parse(disk.value);
  assert.ok(afterFirst.requests.every(request => request.status === 'failed'));

  // Segunda restauración: attemptId sigue autorizando la entrega; el lease de una
  // fallida ya confirmada es obsoleto y no debe persistirse entre versiones.
  await assert.rejects(queue.submit({ ...filters, maxBudget: 2 }), /La cola está llena/);
  const persisted = JSON.parse(disk.value);
  assert.equal(persisted.requests.length, 10, 'ninguna solicitud con intento en vuelo debe salir');
  assert.equal(persisted.dismissed, undefined, 'no debe escribirse ningún tombstone');
  assert.ok(persisted.requests.every(request => request.attemptId !== undefined),
    'la identidad del intento final debe sobrevivir a cada refresh');
  assert.ok(persisted.requests.every(request => request.leaseExpiresAt === undefined),
    'una fallida confirmada no debe conservar un lease obsoleto');
});

test('Restaurar conserva los descartes hasta su TTL aunque excedan el umbral', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const { PLAN_TTL } = await vite.ssrLoadModule('/src/app/services/offline-plan-state.ts');
  const now = Date.now();
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const legacy = Array.from({ length: 60 }, () => ({
    requestId: crypto.randomUUID(), dismissedAt: now,
  }));
  const requests = seedFullQueue(now, false);
  const disk = { value: JSON.stringify({ version: 1, nextSequence: 10, requests, results: [], dismissed: legacy }) };
  const queue = new OfflinePlanQueue({
    load: async () => disk.value,
    save: async value => { disk.value = value; },
    send: async () => { throw new Error('No debe enviarse sin conexión.'); },
  });

  queue.wake();
  await settle();
  const persisted = JSON.parse(disk.value);
  assert.equal(persisted.dismissed.length, 60, 'los descartes vigentes no se recortan por cantidad');
  for (const entry of legacy) {
    assert.ok(persisted.dismissed.some(item => item.requestId === entry.requestId));
  }

  t.mock.timers.setTime(now + PLAN_TTL);
  queue.wake();
  await settle();
  assert.equal(JSON.parse(disk.value).dismissed?.length ?? 0, 0,
    'todos los descartes caducan 24 horas después de su propia fecha');
});

test('Completar una entrega conserva los avisos que no resuelve', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { OfflinePlanQueue } = await vite.ssrLoadModule('/src/app/services/offline-plan-queue.ts');
  const now = Date.parse('2026-12-13T12:00:00Z');
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  for (const notice of [
    'Los datos de planes de hace más de 24 horas caducaron.',
    'Se descartaron datos de planes vencidos o ilegibles.',
  ]) {
    const filters = { audience: 'residente', company: 'amigos', intention: 'explorar' };
    const disk = { value: JSON.stringify({ version: 1, nextSequence: 1, results: [], requests: [{
      requestId: crypto.randomUUID(), sequence: 1, filters, createdAt: now, nextAttemptAt: now,
      attempts: 0, status: 'pending',
    }] }) };
    const queue = new OfflinePlanQueue({
      load: async () => disk.value,
      save: async value => { disk.value = value; },
      send: async () => ({ version_ranking: 2, modo: 'vacio', motivo_fallback: null, resultados: [] }),
    });
    queue.report(notice);
    queue.setConnected(true);
    await settle();
    assert.equal(queue.getSnapshot().notice, notice, 'la entrega no deshace la caducidad ni el descarte');
  }
});
