import {
  BUDGET_OPTIONS,
  CATALOG_AUDIENCES,
  CATALOG_CATEGORIES,
  CATALOG_COMPANIONS,
  CATALOG_INTENTIONS,
} from '../data/catalog-options';
import { PLAN_QUERY_MAX_LENGTH } from '../data/plan-options';
import type { CatalogFilters } from './catalog.service';

/** v2: slugs del catálogo. El formato anterior (etiquetas de texto) se ignora a propósito. */
const STORAGE_KEY = 'queplan-plan-preferences-v2';

/** Preferencias de Perfil: mismos filtros que Inicio, todos opcionales, más texto libre. */
export interface PlanPreferences {
  category?: string;
  intention?: string;
  company?: string;
  audience?: 'residente' | 'turista';
  maxBudget?: number;
  query?: string;
}

type Options = ReadonlyArray<readonly [value: string | number, label: string]>;

function oneOf<T extends string | number>(value: unknown, options: ReadonlyArray<readonly [T, string]>): T | undefined {
  return options.find(([option]) => option === value)?.[0];
}

function labelOf(value: string | number | undefined, options: Options): string | undefined {
  return value === undefined ? undefined : options.find(([option]) => option === value)?.[1];
}

/** Recorta, colapsa espacios y limita la longitud; una cadena vacía equivale a no tener texto. */
export function normalizePlanQuery(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/\s+/g, ' ').trim().slice(0, PLAN_QUERY_MAX_LENGTH).trim();
  return text || undefined;
}

/** Elimina campos vacíos o fuera de las allowlists del catálogo. */
export function sanitizePlanPreferences(data: Record<string, unknown>): PlanPreferences {
  const preferences: PlanPreferences = {
    category: oneOf(data.category, CATALOG_CATEGORIES),
    intention: oneOf(data.intention, CATALOG_INTENTIONS),
    company: oneOf(data.company, CATALOG_COMPANIONS),
    audience: oneOf(data.audience, CATALOG_AUDIENCES),
    maxBudget: oneOf(data.maxBudget, BUDGET_OPTIONS),
    query: normalizePlanQuery(data.query),
  };
  return Object.fromEntries(
    Object.entries(preferences).filter(([, value]) => value !== undefined),
  ) as PlanPreferences;
}

/** Preferencias guardadas desde /profile; null si nunca se guardaron o el JSON no es válido. */
export function loadPlanPreferences(): PlanPreferences | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
    return sanitizePlanPreferences(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** Devuelve si la escritura se confirmó; sin almacenamiento devuelve false. */
export function savePlanPreferences(preferences: PlanPreferences): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizePlanPreferences({ ...preferences })));
    return true;
  } catch {
    return false;
  }
}

/**
 * Borra la clave en lugar de guardar `{}`: `loadPlanPreferences` vuelve a null y
 * Plan puede pedir el contexto en /profile como cuando nunca se guardó nada.
 */
export function clearPlanPreferences(): boolean {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Filtros del catálogo remoto; el texto solo lo usa la búsqueda híbrida. */
export function toCatalogFilters(preferences: PlanPreferences): CatalogFilters {
  return { ...preferences };
}

export function samePlanPreferences(a: PlanPreferences, b: PlanPreferences): boolean {
  const keys: (keyof PlanPreferences)[] = ['category', 'intention', 'company', 'audience', 'maxBudget', 'query'];
  return keys.every((key) => a[key] === b[key]);
}

/** Número de filtros estructurados elegidos (sin contar el texto). */
export function countPlanFilters(preferences: PlanPreferences): number {
  return [preferences.category, preferences.intention, preferences.company, preferences.audience, preferences.maxBudget]
    .filter((value) => value !== undefined).length;
}

/** Etiquetas visibles de los filtros elegidos, en el orden de Perfil. */
export function describePlanFilters(preferences: PlanPreferences): string[] {
  return [
    labelOf(preferences.category, CATALOG_CATEGORIES),
    labelOf(preferences.intention, CATALOG_INTENTIONS),
    labelOf(preferences.company, CATALOG_COMPANIONS),
    labelOf(preferences.audience, CATALOG_AUDIENCES),
    labelOf(preferences.maxBudget, BUDGET_OPTIONS),
  ].filter((label): label is string => label !== undefined);
}
