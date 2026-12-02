import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

/** Coordenadas de una consulta puntual, nunca persistidas ni monitorizadas. */
export interface DeviceLocation {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
}

class LocationUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LocationUnavailableError';
  }
}

function locationErrorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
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
  const native = Capacitor.isNativePlatform();
  if (native) {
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

  // Web: evitar depender de Permissions API (no disponible en todos los Safari).
  if (!native && (!window.isSecureContext || !navigator.geolocation)) {
    throw new LocationUnavailableError('La ubicación web requiere HTTPS o localhost y un navegador compatible.');
  }
  const readPosition = (highAccuracy: boolean) => {
    const options = { enableHighAccuracy: highAccuracy, timeout: 30000, maximumAge: highAccuracy || precise ? 0 : 60000 };
    if (native) return Geolocation.getCurrentPosition(options);
    return new Promise<{ coords: { latitude: number; longitude: number; accuracy: number } }>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });
  };

  // Si el GPS preciso no obtiene señal, intentar una lectura aproximada de la red.
  // No repetir ante permisos denegados ni servicios desactivados.
  let position;
  try {
    position = await readPosition(enableHighAccuracy);
  } catch (error) {
    if (!enableHighAccuracy || !['2', '3', 'OS-PLUG-GLOC-0002', 'OS-PLUG-GLOC-0010'].includes(locationErrorCode(error))) throw error;
    position = await readPosition(false);
  }

  const { latitude, longitude, accuracy } = position.coords;
  if (![latitude, longitude, accuracy].every(Number.isFinite) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0) {
    throw new Error('El dispositivo devolvió coordenadas inválidas.');
  }
  return { latitude, longitude, accuracyMeters: accuracy };
}

/** Mensajes simples sin filtrar coordenadas ni errores internos de los plugins. */
export function describeLocationError(error: unknown): string {
  if (error instanceof LocationPermissionDeniedError || error instanceof LocationUnavailableError) return error.message;
  const code = locationErrorCode(error);
  switch (code) {
    case '1':
    case 'OS-PLUG-GLOC-0008':
    case 'OS-PLUG-GLOC-0003':
      return 'Permiso denegado. Puedes seguir usando QuéPlan! sin ubicación.';
    case 'OS-PLUG-GLOC-0007':
    case 'OS-PLUG-GLOC-0009':
    case 'OS-PLUG-GLOC-0017':
      return 'Activa la ubicación del dispositivo para intentarlo de nuevo.';
    case 'OS-PLUG-GLOC-0018':
      return 'Esta instalación no tiene los permisos de ubicación configurados. Actualiza la aplicación.';
    case 'OS-PLUG-GLOC-0014':
    case 'OS-PLUG-GLOC-0015':
      return 'Los servicios de ubicación de Android no están disponibles. Revisa Google Play Services.';
    case '2':
      return 'No hay señal de ubicación disponible. Intenta en un lugar abierto.';
    case '3':
    case 'OS-PLUG-GLOC-0010':
      return 'No se obtuvo la ubicación a tiempo. Intenta nuevamente.';
    default:
      return 'No pudimos obtener tu ubicación. El catálogo sigue disponible.';
  }
}
