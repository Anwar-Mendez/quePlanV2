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

interface WebLockManager {
  request<T>(name: string, action: () => Promise<T>): Promise<T>;
}

let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('El navegador no ofrece IndexedDB.'));
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'name' });
      request.onerror = () => {
        database = undefined;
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

export async function withOfflinePlanLock<T>(action: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined'
    ? undefined
    : (navigator as Navigator & { locks?: WebLockManager }).locks;
  if (locks) return locks.request(lockName, action);

  const owner = crypto.randomUUID();
  while (!(await acquire(owner))) await new Promise(resolve => setTimeout(resolve, lockPollMs));
  try {
    return await action();
  } finally {
    await release(owner);
  }
}
