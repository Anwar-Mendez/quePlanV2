import { CATALOG_AUDIENCES, CATALOG_COMPANIONS, CATALOG_INTENTIONS } from '../data/catalog-options';
import { matchesBudget, searchCatalog, type CatalogFilters, type CatalogPlace } from './catalog.service';
import { searchHybrid, type HybridPlace, type HybridResult } from './hybrid-search.service';

/** Recomendaciones que ve el usuario (máximo 3) y lugares candidatos para «Sorpréndeme». */
export interface PlanRecommendations {
  recommendations: HybridResult;
  pool: CatalogPlace[];
}

const RECOMMENDATION_LIMIT = 3;

function labelFor(options: ReadonlyArray<readonly [string, string]>, slug: string | undefined): string | null {
  return options.find(([value]) => value === slug)?.[1] ?? null;
}

/** Motivos del respaldo V2: solo afirma lo que el propio lugar confirma en sus datos. */
export function buildFilterReasons(place: CatalogPlace, filters: CatalogFilters): string[] {
  const reasons: string[] = [];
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

/** Convierte resultados V2 al contrato que pinta `RecommendationResults`, sin similitud vectorial. */
function catalogFallback(places: CatalogPlace[], filters: CatalogFilters): HybridResult {
  const resultados: HybridPlace[] = places.slice(0, RECOMMENDATION_LIMIT).map((place) => ({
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

function isAbort(reason: unknown, signal?: AbortSignal): boolean {
  return signal?.aborted === true || (reason instanceof Error && reason.name === 'AbortError');
}

/**
 * Plan: búsqueda híbrida (ranking V2 con motivos) y catálogo V2 en paralelo.
 * Si la híbrida falla (cuota, red, respuesta), las recomendaciones salen del catálogo V2.
 * Cada llamada consume cuota global de la híbrida: el llamador debe evitar repetirla sin cambios.
 */
export async function loadPlanRecommendations(
  filters: CatalogFilters,
  signal?: AbortSignal,
): Promise<PlanRecommendations> {
  const [hybrid, catalog] = await Promise.allSettled([
    searchHybrid(filters, RECOMMENDATION_LIMIT, signal),
    searchCatalog(filters, signal),
  ]);

  if (signal?.aborted) throw new DOMException('Búsqueda cancelada.', 'AbortError');

  if (hybrid.status === 'fulfilled') {
    const pool: CatalogPlace[] = catalog.status === 'fulfilled' ? catalog.value : hybrid.value.resultados;
    return { recommendations: hybrid.value, pool };
  }
  if (catalog.status === 'fulfilled') {
    return { recommendations: catalogFallback(catalog.value, filters), pool: catalog.value };
  }
  if (isAbort(catalog.reason, signal)) throw catalog.reason;
  throw catalog.reason instanceof Error ? catalog.reason : new Error('No se pudieron cargar tus recomendaciones.');
}
