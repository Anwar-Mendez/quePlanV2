import type { CatalogFilters } from './catalog.service';
import { CATALOG_AUDIENCES, CATALOG_CATEGORIES, CATALOG_COMPANIONS, CATALOG_INTENTIONS } from '../data/catalog-options';
import { isRecord, UUID_PATTERN } from '../data/catalog-validation';
import { isHybridResult, type HybridResult } from './hybrid-search.service';

export const PLAN_TTL = 24 * 60 * 60 * 1000;
export const ATTEMPT_LEASE_MS = 90 * 1000;
export const MAX_REQUESTS = 10;
export const MAX_ATTEMPTS = 5;
// Umbral para guardar nuevos descartes como tombstones directos. La evidencia
// migrada desde filas inertes nunca se recorta antes de su TTL.
export const MAX_DISMISSED = 50;
export interface PendingPlan {
  requestId: string;
  sequence: number;
  filters: CatalogFilters;
  createdAt: number;
  attempts: number;
  nextAttemptAt: number;
  status: 'pending' | 'sending' | 'failed';
  attemptId?: string;
  leaseExpiresAt?: number;
  /** Descarte en la fila cuando no hay cupo; conserva la protección durante PLAN_TTL. */
  dismissedAt?: number;
  error?: string;
}

export interface PlanResult { requestId: string; sequence: number; filters: CatalogFilters; result: HybridResult; createdAt: number }

export interface DismissedPlan { requestId: string; dismissedAt: number }

export interface StoredPlans {
  version: 1;
  nextSequence: number;
  requests: PendingPlan[];
  results: PlanResult[];
  dismissed?: DismissedPlan[];
}

const isUint = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const uuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID_PATTERN.test(value);
const fresh = (value: unknown, now: number): value is number =>
  isUint(value) && (value > now || now - value < PLAN_TTL);

export function normalizePlan(value: unknown): CatalogFilters | null {
  if (!isRecord(value)) return null;
  const { company, intention, category, minBudget, maxBudget } = value;
  const audience = CATALOG_AUDIENCES.find(([slug]) => slug === value.audience)?.[0];
  if (Object.keys(value).some(key => !['audience', 'company', 'intention', 'category', 'minBudget', 'maxBudget'].includes(key)) ||
      !audience ||
      typeof company !== 'string' || !CATALOG_COMPANIONS.some(([slug]) => slug === company) ||
      typeof intention !== 'string' || !CATALOG_INTENTIONS.some(([slug]) => slug === intention) ||
      (category !== undefined && (typeof category !== 'string' || !CATALOG_CATEGORIES.some(([slug]) => slug === category))) ||
      (minBudget !== undefined && (!isUint(minBudget) || minBudget > 2147483647)) ||
      (maxBudget !== undefined && (!isUint(maxBudget) || maxBudget > 2147483647)) ||
      (minBudget !== undefined && maxBudget !== undefined && minBudget > maxBudget)) return null;
  return { audience, company, intention, category, minBudget, maxBudget };
}

export function restorePlans(raw: string | null, now = Date.now()) {
  const state: StoredPlans = { version: 1, nextSequence: 0, requests: [], results: [] };
  let discarded = false;
  if (raw === null) return { state, discarded };
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.requests)) return { state, discarded: true };

    const sequences = new Set<number>();
    let nextSequence = isUint(data.nextSequence) ? data.nextSequence : 0;
    if (nextSequence >= Number.MAX_SAFE_INTEGER) nextSequence = 0;
    const nextFreeSequence = (start: number) => {
      let sequence = Number.isSafeInteger(start) && start > 0 ? start : 1;
      for (let inspected = 0; inspected <= sequences.size; inspected++) {
        if (!sequences.has(sequence)) return sequence;
        sequence = sequence < Number.MAX_SAFE_INTEGER ? sequence + 1 : 1;
      }
      return 1;
    };
    const sequenceFor = (row: Record<string, unknown>, legacySequence?: number) => {
      if (isUint(row.sequence) && row.sequence > 0 && !sequences.has(row.sequence)) {
        sequences.add(row.sequence);
        nextSequence = Math.max(nextSequence, row.sequence);
        return row.sequence;
      }
      if (row.sequence !== undefined) discarded = true;
      if (legacySequence === undefined && nextSequence >= Number.MAX_SAFE_INTEGER) nextSequence = 0;
      const sequence = nextFreeSequence(legacySequence ?? nextSequence + 1);
      if (legacySequence === undefined && sequence <= nextSequence) nextSequence = 0;
      sequences.add(sequence);
      nextSequence = Math.max(nextSequence, sequence);
      return sequence;
    };

    if (!Array.isArray(data.results)) discarded = true;
    const resultRows: unknown[] = Array.isArray(data.results) ? data.results : [];
    for (const [index, last] of resultRows.entries()) {
      const filters = isRecord(last) && normalizePlan(last.filters);
      if (!isRecord(last) || !filters || !uuid(last.requestId) || !fresh(last.createdAt, now) ||
          !isHybridResult(last.result, 3) || state.results.length >= MAX_REQUESTS) {
        discarded = true;
        continue;
      }
      const legacySequence = isUint(last.sequence) ? undefined : resultRows.length - index;
      state.results.push({ requestId: last.requestId, sequence: sequenceFor(last, legacySequence), filters,
        result: last.result, createdAt: Math.min(last.createdAt as number, now) });
    }

    // Las filas con descarte en sitio están inertes: no ocupan cupo de la cola, pero
    // el total de filas sigue acotado para no crecer sin límite en el almacenamiento.
    let activeRequests = 0;
    for (const row of data.requests) {
      const filters = isRecord(row) && normalizePlan(row.filters);
      const dismissedAt = isRecord(row) && isUint(row.dismissedAt) ? Math.min(row.dismissedAt, now) : undefined;
      const retainedAt = dismissedAt ?? (isRecord(row) ? row.createdAt : undefined);
      const overCapacity = dismissedAt === undefined
        ? activeRequests >= MAX_REQUESTS
        : state.requests.length >= MAX_REQUESTS + MAX_DISMISSED;
      if (!isRecord(row) || !filters || !uuid(row.requestId) || !isUint(row.createdAt) || !fresh(retainedAt, now) ||
          !isUint(row.attempts) || row.attempts > MAX_ATTEMPTS || !isUint(row.nextAttemptAt) ||
          !['pending','sending','failed'].includes(String(row.status)) ||
          overCapacity || state.requests.some(item => item.requestId === row.requestId)) {
        // Compactar una fila inerte no puede borrar su protección: la marca vigente
        // pasa a la lista de tombstones, que admite evidencia por encima del umbral.
        if (overCapacity && dismissedAt !== undefined && dismissedAt + PLAN_TTL > now &&
            isRecord(row) && uuid(row.requestId) &&
            !state.dismissed?.some(entry => entry.requestId === row.requestId)) {
          state.dismissed = [...(state.dismissed ?? []), { requestId: row.requestId, dismissedAt }];
        }
        discarded = true;
        continue;
      }
      const sequence = sequenceFor(row);
      const attemptId = uuid(row.attemptId) ? row.attemptId : undefined;
      const leaseExpiresAt = isUint(row.leaseExpiresAt) ? row.leaseExpiresAt : undefined;
      if (dismissedAt === undefined) activeRequests += 1;
      const activeAttempt = row.status === 'sending' && attemptId !== undefined &&
        leaseExpiresAt !== undefined && leaseExpiresAt > now && leaseExpiresAt <= now + PLAN_TTL;
      const failed = row.status === 'failed' || (row.attempts === MAX_ATTEMPTS && !activeAttempt);
      // La marca de intento final se conserva aunque la fila ya quedó guardada como
      // 'failed': otra pestaña puede tener el resultado de ese envío y la cola
      // no debe expulsarla. Un fallo confirmado no tiene lease y sigue siendo expulsable.
      const retainLease = attemptId !== undefined && leaseExpiresAt !== undefined && (activeAttempt || failed);
      // Un reloj alterado o un valor corrupto no debe dejar la cola esperando fuera de la ventana útil.
      const nextAttemptAt = row.nextAttemptAt <= now + PLAN_TTL * 2 ? row.nextAttemptAt : now;
      state.requests.push({ requestId: row.requestId, sequence, filters, createdAt: Math.min(row.createdAt as number, now), attempts: row.attempts,
        nextAttemptAt, status: activeAttempt ? 'sending' : failed ? 'failed' : 'pending',
        attemptId,
        leaseExpiresAt: retainLease ? leaseExpiresAt : undefined,
        dismissedAt,
        error: failed ? 'La solicitud se detuvo. Puedes descartarla y volver a solicitarla.' : undefined });
    }

    const dismissedRows = (data as Record<string, unknown>).dismissed;
    if (dismissedRows !== undefined && !Array.isArray(dismissedRows)) discarded = true;
    for (const entry of Array.isArray(dismissedRows) ? dismissedRows : []) {
      if (!isRecord(entry) || !uuid(entry.requestId) || !isUint(entry.dismissedAt)) {
        discarded = true;
        continue;
      }
      if (entry.dismissedAt + PLAN_TTL <= now) continue;
      if (state.dismissed?.some(item => item.requestId === entry.requestId)) continue;
      state.dismissed = [...(state.dismissed ?? []), {
        requestId: entry.requestId, dismissedAt: Math.min(entry.dismissedAt, now),
      }];
    }
    // No se recortan descartes heredados o migrados desde filas inertes que excedan
    // MAX_DISMISSED: borrarlos antes de su TTL permitiría guardar una respuesta que
    // el usuario ya descartó. Todos caducan por su propia fecha de descarte.
    state.nextSequence = nextSequence;
  } catch { discarded = true; }
  return { state, discarded };
}
