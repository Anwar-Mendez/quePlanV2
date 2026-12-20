import { createUuid } from './uuid';

interface LockRecord {
  name: string;
  owner: string;
  expiresAt: number;
}

const databaseName = 'queplan-coordination-v1';
const storeName = 'locks';
const lockName = 'offline-plans';
const lockLeaseMs = 30_000;
const lockPollMs = 25;
// Sin deadline, un registro con vencimiento lejano o IndexedDB bloqueado deja
// la pestaña esperando para siempre.
const lockWaitMs = 10_000;

export class OfflinePlanLockLostError extends Error {
  constructor() {
    super('Se perdió el bloqueo de la cola de planes.');
    this.name = 'OfflinePlanLockLostError';
  }
}

interface WebLockManager {
  request<T>(name: string, action: () => Promise<T>): Promise<T>;
}

let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('El navegador no ofrece IndexedDB.'));
  if (!database) {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(databaseName, 1);
    } catch (error) {
      // Un fallo síncrono (p. ej. SecurityError en modo privado) no debe envenenar
      // las aperturas posteriores con una promesa rechazada cacheada.
      return Promise.reject(error);
    }
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'name' });
      request.onerror = () => {
        reject(request.error ?? new Error('No se pudo abrir el bloqueo de planes.'));
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          database = undefined;
        };
        resolve(db);
      };
    });
    database = opening;
    opening.catch(() => {
      if (database === opening) database = undefined;
    });
  }
  return database;
}

function acquire(owner: string) {
  return openDatabase().then(db => new Promise<boolean>((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    const read = store.get(lockName);
    let acquired = false;
    read.onsuccess = () => {
      const current = read.result as LockRecord | undefined;
      const active = current && typeof current.owner === 'string' &&
        Number.isSafeInteger(current.expiresAt) && current.expiresAt > Date.now();
      if (!active) {
        store.put({ name: lockName, owner, expiresAt: Date.now() + lockLeaseMs } satisfies LockRecord);
        acquired = true;
      }
    };
    transaction.oncomplete = () => resolve(acquired);
    transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo adquirir el bloqueo de planes.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Se canceló el bloqueo de planes.'));
  }));
}

function release(owner: string) {
  return openDatabase().then(db => new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    const read = store.get(lockName);
    read.onsuccess = () => {
      const current = read.result as LockRecord | undefined;
      if (current?.owner === owner) store.delete(lockName);
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo liberar el bloqueo de planes.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Se canceló la liberación del bloqueo de planes.'));
  }));
}

function assertOwner(owner: string) {
  return openDatabase().then(db => new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readonly');
    const store = transaction.objectStore(storeName);
    const read = store.get(lockName);
    let active = false;
    read.onsuccess = () => {
      const current = read.result as LockRecord | undefined;
      active = current?.owner === owner && Number.isSafeInteger(current.expiresAt) && current.expiresAt > Date.now();
    };
    transaction.oncomplete = () => {
      if (active) resolve();
      else reject(new OfflinePlanLockLostError());
    };
    transaction.onerror = () => reject(new OfflinePlanLockLostError());
    transaction.onabort = () => reject(new OfflinePlanLockLostError());
  }));
}

/**
 * Adquisición acotada por el deadline: un `indexedDB.open` bloqueado (por ejemplo
 * por un `deleteDatabase` pendiente) deja la promesa de `acquire` sin resolver, y
 * sin esta carrera el plazo de `lockWaitMs` no se aplicaría nunca. Si la
 * adquisición llega tarde y otorgó el lease, se libera para no retenerlo hasta
 * su vencimiento natural.
 */
function acquireBefore(owner: string, deadline: number): Promise<boolean> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      reject(new OfflinePlanLockLostError());
    }, Math.max(0, deadline - Date.now()));
    acquire(owner).then(acquired => {
      clearTimeout(timer);
      if (settled) {
        if (acquired) void release(owner).catch(() => {});
        return;
      }
      settled = true;
      resolve(acquired);
    }, error => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(error);
      }
    });
  });
}

export async function withOfflinePlanLock<T>(action: (fence: () => Promise<void>) => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined'
    ? undefined
    : (navigator as Navigator & { locks?: WebLockManager }).locks;
  if (locks) return locks.request(lockName, () => action(async () => {}));

  const owner = createUuid();
  const deadline = Date.now() + lockWaitMs;
  while (!(await acquireBefore(owner, deadline))) {
    if (Date.now() >= deadline) throw new OfflinePlanLockLostError();
    await new Promise(resolve => setTimeout(resolve, lockPollMs));
  }
  try {
    return await action(() => assertOwner(owner));
  } finally {
    try {
      await release(owner);
    } catch (error) {
      console.warn('No se pudo liberar el bloqueo de la cola de planes.', error);
    }
  }
}
