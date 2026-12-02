import { useEffect, useRef } from 'react';
import { useIonRouter } from '@ionic/react';
import { useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';

type IonicBackEvent = CustomEvent<{
  register(priority: number, handler: () => void): void;
}>;

/**
 * Único manejador de retroceso de páginas.
 * Las capas de Ionic (menús y diálogos) tienen prioridad mayor; el router
 * mantiene su propio historial de vistas, no el historial externo del WebView.
 */
export default function HardwareBackNavigation() {
  const router = useIonRouter();
  const { pathname } = useLocation();
  const latest = useRef({ router, pathname });
  latest.current = { router, pathname };

  useEffect(() => {
    let active = true;
    const onBack = (event: Event) => {
      (event as IonicBackEvent).detail.register(10, () => {
        const { router: current, pathname: path } = latest.current;
        if (current.canGoBack()) {
          current.goBack();
        } else if (path !== '/explore' && path !== '/') {
          current.push('/explore', 'root', 'replace');
        }
        // En la raíz no cerrar la app accidentalmente.
      });
    };
    document.addEventListener('ionBackButton', onBack);

    // El plugin Android genera el evento DOM backbutton al tener un listener.
    // Ionic lo convierte en ionBackButton y arbitra las prioridades.
    // No navegar aquí: evitar dos retrocesos por una sola pulsación.
    const nativeListener = Capacitor.getPlatform() === 'android'
      ? CapacitorApp.addListener('backButton', () => {})
      : undefined;

    void nativeListener?.then(handle => {
      if (!active) return handle.remove();
    }).catch(() => console.warn('No se pudo registrar el retroceso nativo.'));

    return () => {
      active = false;
      document.removeEventListener('ionBackButton', onBack);
      void nativeListener?.then(handle => handle.remove()).catch(() => {});
    };
  }, []);

  return null;
}
