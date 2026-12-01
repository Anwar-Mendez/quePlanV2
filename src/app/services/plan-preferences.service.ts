import {
  budgetRange,
  budgets,
  companionSlug,
  companions,
  intentionSlug,
  intentions,
  profileSlug,
  profiles,
} from '../data/plan-options';
import type { CatalogFilters } from './catalog.service';

const STORAGE_KEY = 'queplan-plan-preferences';

export interface PlanPreferences {
  profile: string;
  companion: string;
  intention: string;
  budget: string;
}

function isOneOf(value: unknown, options: string[]): value is string {
  return typeof value === 'string' && options.includes(value);
}

/** Preferencias guardadas desde /profile; null si no existen o no son válidas. */
export function loadPlanPreferences(): PlanPreferences | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return null;

    const { profile, companion, intention, budget } = data as Record<string, unknown>;
    if (
      isOneOf(profile, profiles) &&
      isOneOf(companion, companions.map((option) => option.label)) &&
      isOneOf(intention, intentions.map((option) => option.label)) &&
      isOneOf(budget, budgets)
    ) {
      return { profile, companion, intention, budget };
    }
    return null;
  } catch {
    return null;
  }
}

/** Traduce las preferencias de Perfil a los filtros del catálogo remoto. */
export function toCatalogFilters({ profile, companion, intention, budget }: PlanPreferences): CatalogFilters {
  const range = budgetRange[budget] ?? {};
  return {
    audience: profileSlug[profile],
    company: companionSlug[companion],
    intention: intentionSlug[intention],
    minBudget: range.min,
    maxBudget: range.max,
  };
}

export function savePlanPreferences(preferences: PlanPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Sin almacenamiento: el plan se muestra pero no persiste.
  }
}
