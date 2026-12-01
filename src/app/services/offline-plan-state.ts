import type { CatalogFilters } from './catalog.service';
import { CATALOG_CATEGORIES } from '../data/catalog-options';
import { isHybridResult, type HybridResult } from './hybrid-search.service';

export const PLAN_TTL = 24 * 60 * 60 * 1000;
export const MAX_REQUESTS = 10;
export const MAX_ATTEMPTS = 5;
export interface PendingPlan {
  requestId: string;
  filters: CatalogFilters;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  status: 'pending' | 'sending' | 'failed';
  error?: string;
}

export interface PlanResult { requestId: string; filters: CatalogFilters; result: HybridResult; createdAt: number }

export interface StoredPlans {
  version: 1;
  requests: PendingPlan[];
  results: PlanResult[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isUint = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const fresh = (value: unknown, now: number): value is number =>
  isUint(value) && value <= now && now - value < PLAN_TTL;

export function normalizePlan(value: unknown): CatalogFilters | null {
  if (!isObject(value)) return null;
  const { audience, company, intention, category, minBudget, maxBudget } = value;
  if (Object.keys(value).some(key => !['audience','company','intention','category','minBudget','maxBudget'].includes(key)) ||
      (audience !== 'residente' && audience !== 'turista') ||
      typeof company !== 'string' || !['pareja','amigos','solo','familia'].includes(company) ||
      typeof intention !== 'string' || !['comer-conversar','relajarse','crear-aprender','explorar'].includes(intention) ||
      (category !== undefined && (typeof category !== 'string' || !CATALOG_CATEGORIES.some(([slug]) => slug === category))) ||
      (minBudget !== undefined && (!isUint(minBudget) || minBudget > 2147483647)) ||
      (maxBudget !== undefined && (!isUint(maxBudget) || maxBudget > 2147483647)) ||
      (minBudget !== undefined && maxBudget !== undefined && minBudget > maxBudget)) return null;
  return { audience, company, intention, category, minBudget, maxBudget };
}

export function restorePlans(raw: string | null, now = Date.now()) {
  const state: StoredPlans = { version: 1, requests: [], results: [] };
  let discarded = false;
  if (raw === null) return { state, discarded };
  try {
    const data: unknown = JSON.parse(raw);
    if (!isObject(data) || data.version !== 1 || !Array.isArray(data.requests)) return { state, discarded: true };
    for (const row of data.requests) {
      const filters = isObject(row) && normalizePlan(row.filters);
      if (!isObject(row) || !filters || !uuid(row.requestId) || !fresh(row.createdAt, now) ||
          !isUint(row.attempts) || row.attempts > MAX_ATTEMPTS || !isUint(row.nextAttemptAt) ||
          !['pending','sending','failed'].includes(String(row.status)) ||
          state.requests.length >= MAX_REQUESTS || state.requests.some(item => item.requestId === row.requestId)) {
        discarded = true;
        continue;
      }
      const failed = row.status === 'failed' || row.attempts === MAX_ATTEMPTS;
      // Un reloj alterado o un valor corrupto no debe dejar la cola esperando fuera de la ventana útil.
      const nextAttemptAt = row.nextAttemptAt <= now + PLAN_TTL ? row.nextAttemptAt : now;
      state.requests.push({ requestId: row.requestId, filters, createdAt: row.createdAt, attempts: row.attempts,
        nextAttemptAt, status: failed ? 'failed' : 'pending',
        error: failed ? 'La solicitud se detuvo. Puedes descartarla y volver a solicitarla.' : undefined });
    }
    if (!Array.isArray(data.results)) discarded = true;
    for (const last of Array.isArray(data.results) ? data.results : []) {
      const filters = isObject(last) && normalizePlan(last.filters);
      if (isObject(last) && filters && uuid(last.requestId) && fresh(last.createdAt, now) &&
          isHybridResult(last.result, 3) && state.results.length < MAX_REQUESTS) {
        state.results.push({ requestId: last.requestId, filters, createdAt: last.createdAt, result: last.result });
      } else discarded = true;
    }
  } catch { discarded = true; }
  return { state, discarded };
}
