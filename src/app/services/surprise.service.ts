import type { CatalogPlace } from './catalog.service';
import { describePlanFilters, type PlanPreferences } from './plan-preferences.service';

/**
 * Elige un lugar "sorpresa" fuera de las recomendaciones y nunca repite `excludeId`.
 * Devuelve null si no quedan candidatos alternativos: una recomendación no debe
 * presentarse como sorpresa.
 */
export function pickSurprisePlace(
  pool: CatalogPlace[],
  recommendedIds: string[],
  excludeId?: string | null,
): CatalogPlace | null {
  const unexpected = pool.filter((place) =>
    place.id !== excludeId && !recommendedIds.includes(place.id));
  if (unexpected.length === 0) return null;
  return unexpected[Math.floor(Math.random() * unexpected.length)];
}

/** Motivo mostrado bajo el lugar sorpresa. */
export function buildSurpriseReason(preferences: PlanPreferences): string {
  const filters = describePlanFilters(preferences).map((label) => label.toLowerCase());
  return filters.length > 0
    ? `Coincide con tus filtros: ${filters.join(' · ')}.`
    : 'Elegida al azar del catálogo.';
}
