import type { CatalogPlace } from '../services/catalog.service';
import type { RemotePlaceDetail } from '../services/places.service';

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const nullableText = (value: unknown) => value === null || typeof value === 'string';
const nullableInteger = (value: unknown) => value === null ||
  (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
const coordinate = (value: unknown, limit: number) => value === null ||
  (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit);
const stringList = (value: unknown) => Array.isArray(value) && value.every(item => typeof item === 'string');

function hasPlaceFields(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && typeof value.id === 'string' && UUID_PATTERN.test(value.id) &&
    typeof value.nombre === 'string' && value.nombre.trim().length > 0 &&
    typeof value.descripcion === 'string' && typeof value.direccion === 'string' &&
    nullableInteger(value.precio_min_mxn) && nullableInteger(value.precio_max_mxn) &&
    nullableInteger(value.duracion_minutos) && nullableText(value.horarios_texto) &&
    ['ambos', 'residente', 'turista'].some(audience => audience === value.publico_objetivo);
}

export function isCatalogPlace(value: unknown): value is CatalogPlace {
  return hasPlaceFields(value) && stringList(value.categorias) && stringList(value.etiquetas) &&
    stringList(value.categorias_slugs) && stringList(value.etiquetas_slugs) &&
    coordinate(value.latitud, 90) && coordinate(value.longitud, 180) &&
    nullableText(value.portada_ruta) && stringList(value.imagenes_rutas);
}

export function isCatalogList(value: unknown): value is CatalogPlace[] {
  return Array.isArray(value) && value.length <= 50 && value.every(isCatalogPlace) &&
    new Set(value.map(place => place.id.toLowerCase())).size === value.length;
}

export function isRemotePlaceDetail(value: unknown): value is RemotePlaceDetail {
  return hasPlaceFields(value) && Array.isArray(value.categorias) &&
    value.categorias.every(category => isRecord(category) && typeof category.nombre === 'string') &&
    (value.ubicacion === undefined || nullableText(value.ubicacion)) &&
    (value.imagenes_lugar === undefined || (Array.isArray(value.imagenes_lugar) &&
      value.imagenes_lugar.every(photo => isRecord(photo) &&
        typeof photo.id === 'string' && typeof photo.ruta_storage === 'string' &&
        typeof photo.es_portada === 'boolean' && Number.isSafeInteger(photo.orden))));
}
