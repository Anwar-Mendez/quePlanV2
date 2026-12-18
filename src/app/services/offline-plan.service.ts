import { Network } from '@capacitor/network';
import { Preferences } from '@capacitor/preferences';
import { searchHybrid } from './hybrid-search.service';
import { OfflinePlanQueue } from './offline-plan-queue';
import { withOfflinePlanLock } from './offline-plan-lock';
import type { CatalogFilters } from './catalog.service';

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

// El procesador vive durante toda la sesión, incluso al salir de la pestaña Plan.
export async function startOfflinePlans() {
  if (started) return;
  started = true;
  queue.wake();
  let generation = 0;
  try {
    await Network.addListener('networkStatusChange', status => {
      generation++;
      queue.setConnected(status.connected);
    });
  } catch {
    started = false;
    setTimeout(() => { void startOfflinePlans(); }, 60000);
    queue.report('No se pudo observar la red. Se volverá a intentar.');
  }
  const observed = generation;
  try {
    const status = await Network.getStatus();
    if (generation === observed) queue.setConnected(status.connected);
  } catch {
    queue.report('No se pudo comprobar la conexión. Tu solicitud puede guardarse.');
  }
}
