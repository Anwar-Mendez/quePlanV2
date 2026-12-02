import type { DeviceLocation } from './geolocation.service';
import type { HybridPlace } from './hybrid-search.service';

const radians = (value: number) => value * Math.PI / 180;

export function distanceKm(location: DeviceLocation, latitude: number | null, longitude: number | null): number | null {
  if (latitude === null || longitude === null ||
      ![location.latitude, location.longitude, latitude, longitude].every(Number.isFinite) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
      Math.abs(location.latitude) > 90 || Math.abs(location.longitude) > 180) return null;
  const a = Math.sin(radians(latitude - location.latitude) / 2) ** 2 +
    Math.cos(radians(location.latitude)) * Math.cos(radians(latitude)) *
    Math.sin(radians(longitude - location.longitude) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** No altera el score del servidor. Orden local: 70% afinidad, 30% cercanía,
 * con caída suave a 5 km. Sin vector, prioriza texto y después cercanía.
 * Coordenadas ausentes no reciben bonificación; no se inventa una distancia.
 */
export function rankByProximity(places: HybridPlace[], location: DeviceLocation, query?: string): HybridPlace[] {
  const term = normalize(query?.trim() ?? '');
  return places.map((place, index) => {
    const km = distanceKm(location, place.latitud, place.longitud);
    const affinity = typeof place.score === 'number' ? place.score :
      term ? Number(normalize([place.nombre, place.descripcion, place.direccion, ...place.categorias, ...place.etiquetas].join(' ')).includes(term)) : 1;
    const proximity = km === null ? 0 : 1 / (1 + km / 5);
    return { place, index, km, rank: 0.7 * affinity + 0.3 * proximity };
  }).sort((a, b) => {
    const aVector = typeof a.place.score === 'number';
    const bVector = typeof b.place.score === 'number';
    return Number(bVector) - Number(aVector) || b.rank - a.rank || a.index - b.index;
  }).map(({ place, km }) => ({
    ...place,
    razones: [...(place.razones ?? []), km === null ? 'Distancia no disponible.' :
      `Aprox. ${km.toLocaleString('es-MX', { maximumFractionDigits: 1 })} km de ti en línea recta.`],
  }));
}
