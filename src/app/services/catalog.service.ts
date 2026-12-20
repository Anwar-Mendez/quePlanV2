import { Capacitor } from '@capacitor/core';
import { isCatalogList } from '../data/catalog-validation';

/**
 * Acceso al catálogo público de QuéPlan!.
 * Solo utiliza la publishable key; las políticas RLS se aplican en PostgreSQL.
 * Fuente: RPC `public.buscar_lugares_v2` versionada en las migraciones del MVP.
 */
export interface CatalogPlace {
  id: string;
  nombre: string;
  descripcion: string;
  direccion: string;
  precio_min_mxn: number | null;
  precio_max_mxn: number | null;
  duracion_minutos: number | null;
  horarios_texto: string | null;
  publico_objetivo: string;
  categorias: string[];
  etiquetas: string[];
  latitud: number | null;
  longitud: number | null;
  portada_ruta: string | null;
  imagenes_rutas: string[];
  categorias_slugs: string[];
  etiquetas_slugs: string[];
}

export interface CatalogFilters {
  category?: string;
  company?: string;
  intention?: string;
  audience?: 'residente' | 'turista';
  minBudget?: number;
  maxBudget?: number;
  query?: string;
}

const API_URL = import.meta.env.VITE_SUPABASE_URL;
const PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** URL pública de un objeto del bucket de imágenes del catálogo. */
const iosPhotos = import.meta.glob<string>('/src/assets/ios-catalog/*.webp.jpg', {
  eager: true, import: 'default', query: '?url',
});

export function getCatalogImageUrl(path: string | null): string | null {
  if (!API_URL || !path) return null;
  const segments = path.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) return null;
  const iosPhoto = iosPhotos['/src/assets/ios-catalog/' + path + '.jpg'];
  if (iosPhoto && Capacitor.getPlatform() === 'ios') return iosPhoto;
  return `${API_URL.replace(/\/$/, '')}/storage/v1/object/public/imagenes-lugares/${segments.map(encodeURIComponent).join('/')}`;
}

/** Búsqueda textual local para el pequeño catálogo del MVP (máximo 50 lugares). */
export function matchesCatalogText(place: CatalogPlace, query?: string): boolean {
  const normalize = (value: string) =>
    value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const term = normalize(query?.trim() ?? '');
  if (!term) return true;

  const searchable = [place.nombre, place.descripcion, place.direccion,
    ...place.categorias, ...place.etiquetas].join(' ');
  return normalize(searchable).includes(term);
}

/**
 * Misma regla que V2: con presupuesto activo, el lugar necesita precio registrado y su
 * `precio_max_mxn` debe caer dentro del rango. Evita falsos positivos aunque el backend cambie.
 */
export function matchesBudget(
  place: CatalogPlace,
  { minBudget, maxBudget }: Pick<CatalogFilters, 'minBudget' | 'maxBudget'>,
): boolean {
  if (minBudget === undefined && maxBudget === undefined) return true;
  const { precio_min_mxn: minimum, precio_max_mxn: maximum } = place;
  if (typeof minimum !== 'number' || typeof maximum !== 'number') return false;
  return (minBudget === undefined || maximum >= minBudget)
    && (maxBudget === undefined || maximum <= maxBudget);
}

export async function searchCatalog(
  filters: CatalogFilters,
  signal?: AbortSignal,
): Promise<CatalogPlace[]> {
  if (!API_URL || !PUBLISHABLE_KEY) {
    throw new Error('Falta configurar VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY.');
  }
  for (const value of [filters.minBudget, filters.maxBudget]) {
    if (value !== undefined && (!Number.isInteger(value) || value < 0 || value > 2147483647)) {
      throw new Error('El presupuesto debe ser un entero no negativo en MXN.');
    }
  }
  if (filters.minBudget !== undefined && filters.maxBudget !== undefined &&
      filters.minBudget > filters.maxBudget) {
    throw new Error('El presupuesto mínimo no puede superar el presupuesto máximo.');
  }

  const response = await fetch(`${API_URL.replace(/\/$/, '')}/rest/v1/rpc/buscar_lugares_v2`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: PUBLISHABLE_KEY,
    },
    body: JSON.stringify({
      p_categoria_slug: filters.category || null,
      p_compania_slug: filters.company || null,
      p_intencion_slug: filters.intention || null,
      p_publico_objetivo: filters.audience || null,
      p_presupuesto_min: filters.minBudget ?? null,
      p_presupuesto_max: filters.maxBudget ?? null,
      p_limite: 50,
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`No fue posible consultar Supabase (HTTP ${response.status}).`);
  }

  const data: unknown = await response.json();
  if (signal?.aborted) {
    // Igual que el transporte híbrido: un cuerpo completo y válido no se descarta
    // por el deadline. Sin `reason` (WebViews antiguos) no se puede distinguir el
    // timeout propio de una cancelación, así que se entrega el cuerpo y el llamador
    // decide; solo se rechaza una cancelación con motivo conocido.
    const reason: unknown = signal.reason;
    const timedOut = reason instanceof Error && reason.name === 'TimeoutError';
    const reasonDropped = reason === undefined || reason === null;
    if (!timedOut && !reasonDropped) throw reason;
  }
  if (!isCatalogList(data)) {
    throw new Error('Supabase devolvió una respuesta inesperada.');
  }
  return data.filter((place) =>
    matchesBudget(place, filters) && matchesCatalogText(place, filters.query));
}
