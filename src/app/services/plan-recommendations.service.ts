import {
  CATALOG_AUDIENCES,
  CATALOG_CATEGORIES,
  CATALOG_COMPANIONS,
  CATALOG_INTENTIONS,
} from '../data/catalog-options';
import {
  matchesBudget,
  matchesCatalogText,
  searchCatalog,
  type CatalogFilters,
  type CatalogPlace,
} from './catalog.service';
import type { DeviceLocation } from './geolocation.service';
import { rankByProximity } from './distance-ranking';
import { searchHybrid, type HybridPlace, type HybridResult } from './hybrid-search.service';

/** Recomendaciones que ve el usuario (máximo 3) y lugares candidatos para «Sorpréndeme». */
export interface PlanRecommendations {
  recommendations: HybridResult;
  pool: CatalogPlace[];
  /** Candidatos híbridos completos (hasta 50) para reordenar en el dispositivo sin otra consulta. */
  hybrid: HybridResult | null;
}

const RECOMMENDATION_LIMIT = 3;
const HYBRID_CANDIDATE_LIMIT = 50;
const PLAN_REQUEST_TIMEOUT_MS = 10_000;

function labelFor(options: ReadonlyArray<readonly [string, string]>, slug: string | undefined): string | null {
  return options.find(([value]) => value === slug)?.[1] ?? null;
}

/** Motivos del respaldo V2: solo afirma lo que el propio lugar confirma en sus datos. */
export function buildFilterReasons(place: CatalogPlace, filters: CatalogFilters): string[] {
  const reasons: string[] = [];
  const query = filters.query?.trim();
  if (query && matchesCatalogText(place, query)) {
    reasons.push(`Menciona «${query}» en su ficha.`);
  }
  const category = labelFor(CATALOG_CATEGORIES, filters.category);
  if (category && filters.category && place.categorias_slugs.includes(filters.category)) {
    reasons.push(`Categoría: ${category.toLowerCase()}.`);
  }
  const intention = labelFor(CATALOG_INTENTIONS, filters.intention);
  if (intention && filters.intention && place.etiquetas_slugs.includes(filters.intention)) {
    reasons.push(`Encaja con tu intención: ${intention.toLowerCase()}.`);
  }
  const company = labelFor(CATALOG_COMPANIONS, filters.company);
  if (company && filters.company && place.etiquetas_slugs.includes(filters.company)) {
    reasons.push(`Adecuado para ir con compañía: ${company.toLowerCase()}.`);
  }
  const audience = labelFor(CATALOG_AUDIENCES, filters.audience);
  if (audience && (place.publico_objetivo === 'ambos' || place.publico_objetivo === filters.audience)) {
    reasons.push(`Disponible para tu perfil (${audience.toLowerCase()}).`);
  }
  if ((filters.minBudget !== undefined || filters.maxBudget !== undefined) && matchesBudget(place, filters)) {
    reasons.push(`Precio estimado ${place.precio_min_mxn}–${place.precio_max_mxn} MXN por persona, dentro de tu presupuesto.`);
  }
  return reasons;
}

/** Con texto, sube primero (orden estable) los lugares que lo mencionan; no descarta ninguno. */
function prioritizeTextMatches(places: CatalogPlace[], query: string | undefined): CatalogPlace[] {
  if (!query?.trim()) return places;
  const matching = places.filter((place) => matchesCatalogText(place, query));
  return [...matching, ...places.filter((place) => !matching.includes(place))];
}

/** Convierte resultados V2 al contrato que pinta `RecommendationResults`, sin similitud vectorial. */
function catalogFallback(places: CatalogPlace[], filters: CatalogFilters): HybridResult {
  const ranked = prioritizeTextMatches(places, filters.query);
  const resultados: HybridPlace[] = ranked.slice(0, RECOMMENDATION_LIMIT).map((place) => ({
    ...place,
    similitud: null,
    score: null,
    razones: buildFilterReasons(place, filters),
  }));
  return {
    modo: resultados.length === 0 ? 'vacio' : 'catalogo',
    motivo_fallback: 'hibrida_no_disponible',
    resultados,
    version_ranking: 2,
  };
}

/** Ordena localmente por cercanía si hay ubicación; si no, conserva el orden del servidor. */
function rankHybrid(hybrid: HybridResult, filters: CatalogFilters, location?: DeviceLocation | null): HybridResult {
  const ordered = location
    ? rankByProximity(hybrid.resultados, location, filters.query)
    : hybrid.resultados;
  return { ...hybrid, resultados: ordered.slice(0, RECOMMENDATION_LIMIT) };
}

/** Arma las recomendaciones de respaldo con el catálogo V2, aplicando cercanía solo en el dispositivo. */
function buildCatalogPlan(
  places: CatalogPlace[],
  filters: CatalogFilters,
  location?: DeviceLocation | null,
): HybridResult {
  const fallback = catalogFallback(places, filters);
  if (!location) return fallback;
  const candidates: HybridPlace[] = places.map((place) => ({
    ...place,
    similitud: null,
    score: null,
    razones: buildFilterReasons(place, filters),
  }));
  return {
    ...fallback,
    resultados: rankByProximity(candidates, location, filters.query).slice(0, RECOMMENDATION_LIMIT),
  };
}

/**
 * Plan: búsqueda híbrida (ranking V2 con motivos) y catálogo V2 en paralelo.
 * La híbrida se pide con hasta 50 candidatos para poder reordenar en el
 * dispositivo al activar o quitar la ubicación sin gastar otra consulta.
 * El texto libre solo va a la híbrida: `searchCatalog` lo filtraría en local y vaciaría el pool
 * con palabras semánticas («mar»), así que V2 se consulta sin `query`.
 * Si la híbrida falla (cuota, red, respuesta), las recomendaciones salen del catálogo V2.
 */
export async function loadPlanRecommendations(
  filters: CatalogFilters,
  signal?: AbortSignal,
  location?: DeviceLocation | null,
): Promise<PlanRecommendations> {
  if (signal?.aborted) {
    throw signal.reason ?? new DOMException('Búsqueda cancelada.', 'AbortError');
  }
  const { query: _query, ...structured } = filters;
  const controller = new AbortController();
  const cancel = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(() => {
    controller.abort(new DOMException('La búsqueda agotó el tiempo de espera.', 'TimeoutError'));
  }, PLAN_REQUEST_TIMEOUT_MS);
  const [hybrid, catalog] = await Promise.allSettled([
    searchHybrid(filters, HYBRID_CANDIDATE_LIMIT, controller.signal),
    searchCatalog(structured, controller.signal),
  ]).finally(() => {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  });

  if (signal?.aborted) {
    throw signal.reason ?? new DOMException('Búsqueda cancelada.', 'AbortError');
  }

  if (hybrid.status === 'fulfilled') {
    const candidates = hybrid.value;
    const pool: CatalogPlace[] = catalog.status === 'fulfilled' ? catalog.value : candidates.resultados;
    return { recommendations: rankHybrid(candidates, filters, location), pool, hybrid: candidates };
  }
  if (catalog.status === 'fulfilled') {
    return { recommendations: buildCatalogPlan(catalog.value, filters, location), pool: catalog.value, hybrid: null };
  }
  if (controller.signal.aborted) throw controller.signal.reason;
  throw catalog.reason instanceof Error ? catalog.reason : new Error('No se pudieron cargar tus recomendaciones.');
}

/**
 * Reordena las recomendaciones ya cargadas al activar o quitar la ubicación.
 * No hace peticiones de red ni consume cuota.
 */
export function applyPlanLocation(
  base: PlanRecommendations,
  filters: CatalogFilters,
  location?: DeviceLocation | null,
): PlanRecommendations {
  if (base.hybrid) {
    return { ...base, recommendations: rankHybrid(base.hybrid, filters, location) };
  }
  return {
    ...base,
    recommendations: buildCatalogPlan(base.pool, filters, location),
  };
}
