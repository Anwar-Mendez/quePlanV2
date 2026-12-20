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

// Un único documento compatible evita dividir el trabajo entre pestañas o versiones.
const key = 'queplan.offline-plans.v1';
const queue = new OfflinePlanQueue({
  load: async () => (await Preferences.get({ key })).value,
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
