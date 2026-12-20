import { Network } from '@capacitor/network';

/**
 * Estado de conectividad compartido por la UI y la cola offline.
 * Parte de `navigator.onLine` y se actualiza con el plugin Network y los
 * eventos del navegador, para que Plan, /test y la cola no discrepen.
 */
let connected = typeof navigator === 'undefined' ? true : navigator.onLine;
let browserListenersReady = false;
let nativeListenerReady = false;
let nativeRegistration: Promise<void> | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let generation = 0;
const listeners = new Set<() => void>();

function update(value: boolean) {
  if (connected === value) return;
  connected = value;
  listeners.forEach((listener) => listener());
}

function attachBrowserListeners() {
  if (browserListenersReady || typeof window === 'undefined') return;
  browserListenersReady = true;
  window.addEventListener('online', () => { generation++; update(true); });
  window.addEventListener('offline', () => { generation++; update(false); });
}

function scheduleNativeRetry() {
  if (retryTimer !== undefined) return;
  retryTimer = setTimeout(() => {
    retryTimer = undefined;
    void attachNativeListener();
  }, 60000);
}

function attachNativeListener(): Promise<void> {
  if (nativeListenerReady) return Promise.resolve();
  // Startup llama a startConnectivity desde dos lugares: comparte la misma
  // promesa para no registrar dos callbacks del plugin.
  nativeRegistration ??= (async () => {
    try {
      await Network.addListener('networkStatusChange', (status) => {
        generation++;
        update(status.connected);
      });
      nativeListenerReady = true;
      // Network no reproduce cambios ocurridos antes de registrar el listener.
      await refreshConnectivity();
    } catch {
      // El puente nativo puede no estar listo: se reintenta sin bloquear la UI.
      scheduleNativeRetry();
    } finally {
      nativeRegistration = undefined;
    }
  })();
  return nativeRegistration;
}

export function getConnectivitySnapshot(): boolean {
  return connected;
}

export function subscribeConnectivity(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * Relee el estado real de la red. Se usa antes de un reintento explícito para
 * no depender de que el evento `online` haya llegado al WebView.
 */
export async function refreshConnectivity(): Promise<boolean> {
  const observed = generation;
  try {
    const status = await Network.getStatus();
    // Un evento más reciente tiene prioridad sobre la lectura bajo demanda.
    if (generation === observed) update(status.connected);
  } catch {
    // En web sin plugin, `navigator.onLine` es el respaldo.
    if (typeof navigator !== 'undefined' && generation === observed) update(navigator.onLine);
  }
  return connected;
}

export async function startConnectivity() {
  attachBrowserListeners();
  await attachNativeListener();
  await refreshConnectivity();
}
