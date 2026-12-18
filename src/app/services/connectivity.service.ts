import { Network } from '@capacitor/network';

/**
 * Estado de conectividad compartido por la UI y la cola offline.
 * Parte de `navigator.onLine` y se actualiza con el plugin Network y los
 * eventos del navegador, para que Plan, /test y la cola no discrepen.
 */
let connected = typeof navigator === 'undefined' ? true : navigator.onLine;
let started = false;
const listeners = new Set<() => void>();

function update(value: boolean) {
  if (connected === value) return;
  connected = value;
  listeners.forEach((listener) => listener());
}

export function getConnectivitySnapshot(): boolean {
  return connected;
}

export function subscribeConnectivity(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export async function startConnectivity() {
  if (started) return;
  started = true;
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => update(true));
    window.addEventListener('offline', () => update(false));
  }
  try {
    await Network.addListener('networkStatusChange', (status) => update(status.connected));
    update((await Network.getStatus()).connected);
  } catch {
    // En web sin plugin, los eventos online/offline y navigator.onLine son el respaldo.
  }
}
