import { isCatalogPlace, isRecord } from '../data/catalog-validation';
import type { CatalogFilters, CatalogPlace } from './catalog.service';

export interface HybridPlace extends CatalogPlace {
  similitud: number | null;
  score?: number | null;
  coincidencia_textual?: number | null;
  razones?: string[];
}

export interface HybridResult {
  modo: 'hibrido' | 'catalogo' | 'vacio';
  motivo_fallback: string | null;
  resultados: HybridPlace[];
  version_ranking?: 2;
}

export type HybridErrorKind = 'http' | 'network' | 'timeout' | 'aborted' | 'configuration' | 'response';

/** Contrato estable para decidir reintentos sin interpretar mensajes de UI. */
export class HybridSearchError extends Error {
  readonly kind: HybridErrorKind;
  readonly status: number | null;
  readonly retryAfterMs: number | null;
  readonly retryable: boolean;

  constructor(message: string, kind: HybridErrorKind, status: number | null = null, retryAfterMs: number | null = null) {
    super(message);
    this.name = 'HybridSearchError';
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.retryable = kind === 'network' || kind === 'timeout' ||
      (kind === 'http' && status !== null && (status === 408 || status === 429 || (status >= 500 && status < 600)));
  }
}

function parseRetryAfter(value: string | null): number | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const milliseconds = Number(trimmed) * 1000;
    return Number.isSafeInteger(milliseconds) ? milliseconds : null;
  }
  // Retry-After también admite una fecha HTTP.
  const date = Date.parse(trimmed);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

function transportError(error: unknown, signal?: AbortSignal): HybridSearchError {
  const reason: unknown = signal?.aborted ? signal.reason : error;
  if (reason instanceof Error && reason.name === 'TimeoutError') {
    return new HybridSearchError('La búsqueda agotó el tiempo de espera.', 'timeout');
  }
  if (signal?.aborted || (reason instanceof Error && reason.name === 'AbortError')) {
    return new HybridSearchError('Búsqueda cancelada.', 'aborted');
  }
  return new HybridSearchError('No se pudo conectar con el recomendador.', 'network');
}

function validScore(value: unknown, min: number, max: number): boolean {
  return value === null || (typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max);
}

export function isHybridResult(data: unknown, limit: number): data is HybridResult {
  if (!isRecord(data) || data.version_ranking !== 2 ||
      (data.modo !== 'hibrido' && data.modo !== 'catalogo' && data.modo !== 'vacio') ||
      (data.motivo_fallback !== null && typeof data.motivo_fallback !== 'string') ||
      !Array.isArray(data.resultados) || data.resultados.length > limit) return false;
  if ((data.modo === 'vacio') !== (data.resultados.length === 0)) return false;
  const ids = new Set<string>();
  let hasVector = false;
  for (const place of data.resultados) {
    if (!isRecord(place) || !isCatalogPlace(place) || ids.has(place.id.toLowerCase()) ||
        !validScore(place.similitud, -1, 1) || !validScore(place.score, 0, 1) ||
        !Array.isArray(place.razones) || !place.razones.every((reason: unknown) => typeof reason === 'string') ||
        (place.similitud === null) !== (place.score === null)) return false;
    ids.add(place.id.toLowerCase());
    if (place.similitud !== null) hasVector = true;
  }
  return (data.modo === 'hibrido') === hasVector;
}

const HYBRID_FILTER_FIELDS = [
  'category', 'company', 'intention', 'audience', 'minBudget', 'maxBudget', 'query',
] as const;

/** Construye el cuerpo por allowlist: el servidor rechaza cualquier campo extraño. */
function buildHybridBody(filters: CatalogFilters, limit: number) {
  const body: Record<string, unknown> = { limit, rankingVersion: 2 };
  for (const field of HYBRID_FILTER_FIELDS) {
    if (filters[field] !== undefined) body[field] = filters[field];
  }
  return body;
}

/** Transporte sin dependencia de Vite; permite pruebas deterministas sin consumir cuota. */
export async function requestHybrid(
  url: string | undefined,
  key: string | undefined,
  filters: CatalogFilters,
  limit = 3,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<HybridResult> {
  if (!url || !key) throw new HybridSearchError('Falta configurar Supabase.', 'configuration');
  let response: Response;
  try {
    response = await fetcher(`${url.replace(/\/$/, '')}/functions/v1/buscar-lugares-hibrido`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(buildHybridBody(filters, limit)),
      signal,
    });
  } catch (error) {
    throw transportError(error, signal);
  }
  if (!response.ok) {
    const message = response.status === 429
      ? 'Límite temporal de búsqueda alcanzado. Intenta más tarde.'
      : response.status === 400
        ? 'Revisa los filtros y el presupuesto.'
        : 'No se pudo consultar la búsqueda híbrida.';
    throw new HybridSearchError(message, 'http', response.status, parseRetryAfter(response.headers.get('Retry-After')));
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch (error) {
    if (signal?.aborted || !(error instanceof SyntaxError)) throw transportError(error, signal);
    throw new HybridSearchError('Respuesta inesperada del recomendador.', 'response', response.status);
  }
  if (signal?.aborted) {
    // Una respuesta completa y válida no se descarta por el deadline. Los WebViews
    // que no conservan `reason` no permiten distinguir ese timeout de una
    // cancelación, así que se entrega el cuerpo y cada llamador decide: Plan y
    // /test ignoran resultados de señales abortadas y la cola valida el intento.
    // Solo se rechaza una cancelación con motivo conocido (p. ej. AbortError).
    const reason: unknown = signal.reason;
    const timedOut = reason instanceof Error && reason.name === 'TimeoutError';
    const reasonDropped = reason === undefined || reason === null;
    if (!timedOut && !reasonDropped) throw transportError(reason, signal);
  }
  if (!isHybridResult(data, limit)) {
    throw new HybridSearchError('Respuesta inesperada del recomendador.', 'response', response.status);
  }
  return data;
}

export async function searchHybrid(filters: CatalogFilters, limit = 3, signal?: AbortSignal): Promise<HybridResult> {
  return requestHybrid(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, filters, limit, signal);
}
