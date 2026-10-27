import { intentionPlaces } from '../data/plan-options';
import { getAllPlaces } from '../data/places';
import type { PlaceCatalog } from '../types/place';
import type { PlanPreferences } from './plan-preferences.service';

/**
 * Elige un lugar "sorpresa" para las preferencias del usuario.
 * Prioriza lugares fuera de las recomendaciones de su intención y nunca repite `excludeId`.
 * Hoy usa los datos locales; se puede sustituir por una consulta al catálogo sin cambiar la UI.
 */
export function pickSurprisePlace(preferences: PlanPreferences, excludeId?: string): PlaceCatalog | null {
  const recommended = intentionPlaces[preferences.intention] ?? [];
  const available = getAllPlaces().filter((place) => place.id !== excludeId);
  const unexpected = available.filter((place) => !recommended.includes(place.id));
  const candidates = unexpected.length > 0 ? unexpected : available;

  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

/** Motivo mostrado bajo el lugar sorpresa. */
export function buildSurpriseReason({ profile, budget }: PlanPreferences): string {
  return `Coincide con tu perfil (${profile.toLowerCase()}) y tu presupuesto (${budget}).`;
}
