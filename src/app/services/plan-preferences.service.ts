import { budgets, companions, intentions, profiles } from '../data/plan-options';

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

export function savePlanPreferences(preferences: PlanPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Sin almacenamiento: el plan se muestra pero no persiste.
  }
}
