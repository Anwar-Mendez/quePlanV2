import { Preferences } from '@capacitor/preferences';
import { searchHybrid } from './hybrid-search.service';
import { OfflinePlanQueue } from './offline-plan-queue';
import { withOfflinePlanLock } from './offline-plan-lock';
import {
  getConnectivitySnapshot,
  startConnectivity,
  subscribeConnectivity,
} from './connectivity.service';
import type { CatalogFilters } from './catalog.service';

const key = 'queplan.offline-plans.v2';
const legacyKey = 'queplan.offline-plans.v1';

// El handoff se versiona por clave: un lector v1 no debe recibir el documento nuevo
// en su misma clave, porque lo normalizaría sin los campos nuevos y lo reescribiría.
async function load() {
  const current = await Preferences.get({ key });
  if (current.value !== null) return current.value;
  const legacy = await Preferences.get({ key: legacyKey });
  if (legacy.value === null) return null;
  await Preferences.set({ key, value: legacy.value });
  await Preferences.remove({ key: legacyKey });
  return legacy.value;
}

const queue = new OfflinePlanQueue({
  load,
  save: value => Preferences.set({ key, value }),
  send: (filters, signal) => searchHybrid(filters, 3, signal),
  runExclusive: withOfflinePlanLock,
});

export const subscribeOfflinePlans = queue.subscribe;
export const getOfflinePlans = queue.getSnapshot;
export const submitOfflinePlan = (filters: CatalogFilters) => queue.submit(filters);
export const dismissOfflinePlan = (id: string) => queue.dismiss(id);

let started = false;
let unsubscribe: (() => void) | undefined;

// El procesador vive durante toda la sesión, incluso al salir de la pestaña Plan.
// Comparte el estado de red con Plan y /test: evento nativo, evento del navegador
// y navigator.onLine como respaldo, en lugar de depender solo de Network.getStatus.
export async function startOfflinePlans() {
  if (started) return;
  started = true;
  queue.wake();
  unsubscribe ??= subscribeConnectivity(() => {
    queue.setConnected(getConnectivitySnapshot());
  });
  await startConnectivity();
  queue.setConnected(getConnectivitySnapshot());
}
