import type { PlaceSummary } from '../types/place';

const API_URL = import.meta.env.VITE_SUPABASE_URL;
const PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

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

    parsePoint(hex: string): { lat: number; lng: number } {
        const bytes = new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)));
        const view = new DataView(bytes.buffer);
        return { lng: view.getFloat64(9, true), lat: view.getFloat64(17, true) };
    }

}
