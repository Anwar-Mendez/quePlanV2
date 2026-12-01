import type { CatalogPlace } from './catalog.service';
import { describePlanFilters, type PlanPreferences } from './plan-preferences.service';

/**
 * Elige un lugar "sorpresa" del catálogo ya filtrado con las preferencias del usuario.
 * Prioriza lugares fuera de las recomendaciones y nunca repite `excludeId`.
 */
export function pickSurprisePlace(
  pool: CatalogPlace[],
  recommendedIds: string[],
  excludeId?: string,
): CatalogPlace | null {
  const available = pool.filter((place) => place.id !== excludeId);
  const unexpected = available.filter((place) => !recommendedIds.includes(place.id));
  const candidates = unexpected.length > 0 ? unexpected : available;

  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

/** Motivo mostrado bajo el lugar sorpresa. */
export function buildSurpriseReason(preferences: PlanPreferences): string {
  const filters = describePlanFilters(preferences).map((label) => label.toLowerCase());
  return filters.length > 0
    ? `Coincide con tus filtros: ${filters.join(' · ')}.`
    : 'Elegida al azar del catálogo.';
}
