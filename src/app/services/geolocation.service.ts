import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

/** Coordenadas de una consulta puntual, nunca persistidas ni monitorizadas. */
export interface DeviceLocation {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
}

export class LocationPermissionDeniedError extends Error {
  constructor() {
    super('Permiso de ubicación denegado. Puedes continuar explorando sin GPS.');
    this.name = 'LocationPermissionDeniedError';
  }
}

/**
 * Solicita una lectura puntual SOLO después de una acción del usuario.
 * Sin seguimiento en segundo plano, sin almacenamiento y sin envío a Supabase.
 */
export async function getDeviceLocation(precise = false): Promise<DeviceLocation> {
  let enableHighAccuracy = precise;
  if (Capacitor.isNativePlatform()) {
    const current = await Geolocation.checkPermissions();
    if (current.coarseLocation === 'denied' && current.location === 'denied') {
      throw new LocationPermissionDeniedError();
    }

    const permissions = current.location === 'granted' || current.coarseLocation === 'granted'
      ? current
      : await Geolocation.requestPermissions({ permissions: [precise ? 'location' : 'coarseLocation'] });

    if (permissions.coarseLocation !== 'granted' && permissions.location !== 'granted') {
      throw new LocationPermissionDeniedError();
    }

    // En Android, activar alta precisión con solo el permiso aproximado vuelve a pedir permiso.
    enableHighAccuracy = precise && permissions.location === 'granted';
  }

  // En web, el navegador pide el permiso al solicitar la posición.
  const position = await Geolocation.getCurrentPosition({
    enableHighAccuracy,
    timeout: 15000,
    maximumAge: precise ? 0 : 60000,
  });

  const { latitude, longitude, accuracy } = position.coords;
  if (![latitude, longitude, accuracy].every(Number.isFinite) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0) {
    throw new Error('El dispositivo devolvió coordenadas inválidas.');
  }
  return { latitude, longitude, accuracyMeters: accuracy };
}

/** Mensajes simples sin filtrar coordenadas ni errores internos de los plugins. */
export function describeLocationError(error: unknown): string {
  if (error instanceof LocationPermissionDeniedError) return error.message;
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code) : '';
  switch (code) {
    case '1':
    case 'OS-PLUG-GLOC-0003':
      return 'Permiso denegado. Puedes seguir usando QuéPlan! sin ubicación.';
    case 'OS-PLUG-GLOC-0007':
    case 'OS-PLUG-GLOC-0009':
    case 'OS-PLUG-GLOC-0017':
      return 'Activa la ubicación del dispositivo para intentarlo de nuevo.';
    case '3':
    case 'OS-PLUG-GLOC-0010':
      return 'No se obtuvo la ubicación a tiempo. Intenta nuevamente.';
    default:
      return 'No pudimos obtener tu ubicación. El catálogo sigue disponible.';
  }
}
