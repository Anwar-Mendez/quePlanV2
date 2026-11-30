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

export async function searchHybrid(filters: CatalogFilters, limit = 3, signal?: AbortSignal): Promise<HybridResult> {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Falta configurar Supabase.');
  const response = await fetch(`${url.replace(/\/$/, '')}/functions/v1/buscar-lugares-hibrido`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...filters, limit, rankingVersion: 2 }),
    signal,
  });
  if (response.status === 429) throw new Error('Límite temporal de búsqueda alcanzado. Intenta más tarde.');
  if (response.status === 400) throw new Error('Revisa los filtros y el presupuesto.');
  if (!response.ok) throw new Error('No se pudo consultar la búsqueda híbrida.');
  const data: HybridResult = await response.json();
  if (!['hibrido', 'catalogo', 'vacio'].includes(data.modo) || !Array.isArray(data.resultados)) {
    throw new Error('Respuesta inesperada del recomendador.');
  }
  return data;
}
