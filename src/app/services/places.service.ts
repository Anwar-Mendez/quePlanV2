import type { Category } from '../types/category';
import type { Place, PlaceSummary } from '../types/place';

const API_URL = import.meta.env.VITE_SUPABASE_URL;
const PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export type RemotePlaceDetail = Pick<
    Place,
    | 'id'
    | 'nombre'
    | 'descripcion'
    | 'direccion'
    | 'precio_min_mxn'
    | 'precio_max_mxn'
    | 'duracion_minutos'
    | 'horarios_texto'
    | 'publico_objetivo'
> & {
    categorias: Pick<Category, 'nombre'>[];
};

export default class PlacesService {
    
    constructor() {}

    async searchPlaces(): Promise<PlaceSummary[]> {
    const res = await fetch(`${API_URL}/rest/v1/lugares?select=id,nombre,ubicacion,precio_min_mxn,categorias(nombre)`, {
        headers: { apikey: PUBLISHABLE_KEY },
    });

    if (!res.ok) {
        throw new Error(`No fue posible consultar los lugares (HTTP ${res.status}).`);
    }

    const places: PlaceSummary[] = await res.json();
    return places;
    }

    async getPlaceById(id: string, signal?: AbortSignal): Promise<RemotePlaceDetail | null> {
        if (!API_URL || !PUBLISHABLE_KEY) {
            throw new Error('Falta configurar VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY.');
        }

        const url = `${API_URL.replace(/\/$/, '')}/rest/v1/lugares` +
            '?select=id,nombre,descripcion,direccion,precio_min_mxn,precio_max_mxn,' +
            'duracion_minutos,horarios_texto,publico_objetivo,categorias(nombre)' +
            `&id=eq.${encodeURIComponent(id)}&limit=1`;
        const res = await fetch(url, {
            headers: { apikey: PUBLISHABLE_KEY },
            signal,
        });

        if (!res.ok) {
            throw new Error(`No fue posible consultar el lugar (HTTP ${res.status}).`);
        }

        const data: unknown = await res.json();
        if (!Array.isArray(data)) {
            throw new Error('Supabase devolvió una respuesta inesperada.');
        }

        return (data[0] as RemotePlaceDetail | undefined) ?? null;
    }

    parsePoint(hex: string): { lat: number; lng: number } {
        const bytes = new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)));
        const view = new DataView(bytes.buffer);
        return { lng: view.getFloat64(9, true), lat: view.getFloat64(17, true) };
    }

}
