import { Preferences } from '@capacitor/preferences';
import { isCatalogList, isRecord, isRemotePlaceDetail } from '../data/catalog-validation';
import { searchCatalog, type CatalogFilters, type CatalogPlace } from './catalog.service';
import PlacesService, { type RemotePlaceDetail } from './places.service';

const DAY = 24 * 60 * 60 * 1000;
const placesService = new PlacesService();

interface Entry<T> {
  key: string;
  savedAt: number;
  data: T;
}

interface Cache<T> {
  read(key: string): Promise<Entry<T> | undefined>;
  save(key: string, data: T | null): Promise<void>;
}

// Cada colección serializa sus lecturas y escrituras para conservar actualizaciones concurrentes.
function createCache<T>(
  name: string,
  limit: number,
  validate: (data: unknown, key: string) => data is T,
  fields: string[],
): Cache<T> {
  const key = `queplan.offline.${name}.v1`;
  let previous = Promise.resolve();
  function access(entryKey: string, update?: T | null) {
    const operation = previous.then(async () => {
      const { value } = await Preferences.get({ key });
      let decoded: unknown = null;
      if (value) {
        try { decoded = JSON.parse(value); } catch { /* Se descarta la colección ilegible. */ }
      }
      const rows: unknown[] = isRecord(decoded) && decoded.version === 1 && Array.isArray(decoded.entries)
        ? decoded.entries : [];
      const now = Date.now();
      let entries = rows.filter((row): row is Entry<T> =>
        isRecord(row) && typeof row.key === 'string' && typeof row.savedAt === 'number' &&
        Number.isSafeInteger(row.savedAt) && row.savedAt <= now && row.savedAt > now - DAY &&
        validate(row.data, row.key),
      ).slice(0, limit);
      if (update !== undefined) {
        entries = entries.filter(entry => entry.key !== entryKey);
        if (update !== null) entries.unshift({ key: entryKey, savedAt: now, data: update });
        entries = entries.slice(0, limit);
      }
      if (update !== undefined || (value && (!rows.length || entries.length !== rows.length))) {
        if (entries.length) {
          // Persiste únicamente los campos públicos solicitados al catálogo.
          const encoded = JSON.stringify({ version: 1, entries },
            ['version', 'entries', 'key', 'savedAt', 'data', ...fields]);
          await Preferences.set({ key, value: encoded });
        } else {
          await Preferences.remove({ key });
        }
      }
      return entries.find(entry => entry.key === entryKey);
    });
    previous = operation.then(() => {}, () => {});
    return operation;
  }
  return { read: entryKey => access(entryKey), save: async (entryKey, data) => { await access(entryKey, data); } };
}

const placeFields = [
  'id', 'nombre', 'descripcion', 'direccion', 'precio_min_mxn', 'precio_max_mxn',
  'duracion_minutos', 'horarios_texto', 'publico_objetivo', 'categorias',
];
const catalogCache = createCache<CatalogPlace[]>('catalog', 10, isCatalogList, [
  ...placeFields, 'etiquetas', 'categorias_slugs', 'etiquetas_slugs', 'latitud', 'longitud',
  'portada_ruta', 'imagenes_rutas',
]);
const detailCache = createCache<RemotePlaceDetail>('places', 50,
  (data, key): data is RemotePlaceDetail => isRemotePlaceDetail(data) && data.id.toLowerCase() === key,
  [...placeFields, 'ubicacion', 'imagenes_lugar', 'ruta_storage', 'es_portada', 'orden'],
);

export class CatalogConnectionError extends Error {}

/** Compatible con WebKit antiguo donde AbortSignal no tiene throwIfAborted ni reason. */
function assertNotAborted(signal: AbortSignal) {
  if (!signal.aborted) return;
  throw signal.reason ?? new DOMException('Búsqueda cancelada.', 'AbortError');
}

async function loadWithCache<T>(cache: Cache<T>, key: string, load: () => Promise<T | null>, signal: AbortSignal) {
  let data: T | null;
  try {
    data = await load();
  } catch (error) {
    if (signal.aborted || !(error instanceof TypeError)) throw error;
    const entry = await cache.read(key).catch(() => undefined);
    assertNotAborted(signal);
    if (entry) return { data: entry.data, savedAt: entry.savedAt };
    throw new CatalogConnectionError('Conexión no disponible. Estás sin una copia guardada vigente.');
  }
  assertNotAborted(signal);
  // Un fallo del almacenamiento local no impide consultar datos actuales.
  await cache.save(key, data).catch(() => {});
  assertNotAborted(signal);
  return { data, savedAt: null };
}

export async function loadHomeCatalog(filters: CatalogFilters, signal: AbortSignal) {
  const key = JSON.stringify([
    filters.category ?? null, filters.company ?? null, filters.intention ?? null,
    filters.audience ?? null, filters.minBudget ?? null, filters.maxBudget ?? null,
    filters.query ?? null,
  ]);
  const result = await loadWithCache(catalogCache, key, () => searchCatalog(filters, signal), signal);
  return { places: result.data ?? [], savedAt: result.savedAt };
}

export function loadPlaceDetail(id: string, signal: AbortSignal) {
  const key = id.toLowerCase();
  return loadWithCache(detailCache, key, () => placesService.getPlaceById(key, signal), signal);
}

export function cachedDataNotice(savedAt: number) {
  const date = new Date(savedAt).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });
  return `Datos guardados el ${date}. Las fotos pueden requerir conexión.`;
}
