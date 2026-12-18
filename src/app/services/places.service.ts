import { isRecord, isRemotePlaceDetail, UUID_PATTERN } from '../data/catalog-validation';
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
    /** Punto WKB/EWKB en hex; opcional para conservar copias guardadas antes de pedirlo. */
    ubicacion?: string | null;
    imagenes_lugar?: { id: string; ruta_storage: string; es_portada: boolean; orden: number }[];
};

const nullableInteger = (value: unknown) => value === null ||
    (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);

/** Comprueba solo los campos que solicita `searchPlaces`; las filas inválidas se descartan. */
function isPlaceSummary(value: unknown): value is PlaceSummary {
    return isRecord(value) &&
        typeof value.id === 'string' && UUID_PATTERN.test(value.id) &&
        typeof value.nombre === 'string' && value.nombre.trim().length > 0 &&
        (value.ubicacion === null || typeof value.ubicacion === 'string') &&
        nullableInteger(value.precio_min_mxn) &&
        Array.isArray(value.categorias) &&
        value.categorias.every(category => isRecord(category) && typeof category.nombre === 'string') &&
        (value.imagenes_lugar === undefined || (Array.isArray(value.imagenes_lugar) &&
            value.imagenes_lugar.every(photo => isRecord(photo) &&
                typeof photo.ruta_storage === 'string' && typeof photo.es_portada === 'boolean' &&
                Number.isSafeInteger(photo.orden))));
}

export default class PlacesService {
    async searchPlaces(signal?: AbortSignal): Promise<PlaceSummary[]> {
        if (!API_URL || !PUBLISHABLE_KEY) {
            throw new Error('Falta configurar VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY.');
        }

        const res = await fetch(`${API_URL.replace(/\/$/, '')}/rest/v1/lugares?select=id,nombre,ubicacion,precio_min_mxn,categorias(nombre),imagenes_lugar(ruta_storage,es_portada,orden)`, {
            headers: { apikey: PUBLISHABLE_KEY },
            signal,
        });

        if (!res.ok) {
            throw new Error(`No fue posible consultar los lugares (HTTP ${res.status}).`);
        }

        const data: unknown = await res.json();
        if (!Array.isArray(data)) {
            throw new Error('Supabase devolvió una respuesta inesperada.');
        }

        return data.filter(isPlaceSummary);
    }

    async getPlaceById(id: string, signal?: AbortSignal): Promise<RemotePlaceDetail | null> {
        if (!API_URL || !PUBLISHABLE_KEY) {
            throw new Error('Falta configurar VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY.');
        }

        const url = `${API_URL.replace(/\/$/, '')}/rest/v1/lugares` +
            '?select=id,nombre,descripcion,direccion,ubicacion,precio_min_mxn,precio_max_mxn,' +
            'duracion_minutos,horarios_texto,publico_objetivo,categorias(nombre),' +
            'imagenes_lugar(id,ruta_storage,es_portada,orden)' +
            `&id=eq.${encodeURIComponent(id)}&limit=1`;
        const res = await fetch(url, {
            headers: { apikey: PUBLISHABLE_KEY },
            signal,
        });

        if (!res.ok) {
            throw new Error(`No fue posible consultar el lugar (HTTP ${res.status}).`);
        }

        const data: unknown = await res.json();
        if (!Array.isArray(data) || data.length > 1) {
            throw new Error('Supabase devolvió una respuesta inesperada.');
        }
        if (!data.length) return null;
        const place: unknown = data[0];
        if (!isRemotePlaceDetail(place) || place.id.toLowerCase() !== id.toLowerCase()) {
            throw new Error('Supabase devolvió una ficha inesperada.');
        }
        return place;
    }

    parsePoint(value: unknown): { lat: number; lng: number } | null {
        if (typeof value !== 'string') return null;

        // Point 2D en WKB (21 bytes) o EWKB con SRID (25 bytes).
        const hex = value.replace(/^\\x/i, '');
        if ((hex.length !== 42 && hex.length !== 50) || /[^0-9a-f]/i.test(hex)) return null;
        const bytes = Uint8Array.from({ length: hex.length / 2 }, (_, index) =>
            Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16),
        );
        const view = new DataView(bytes.buffer);
        const byteOrder = view.getUint8(0);
        if (byteOrder !== 0 && byteOrder !== 1) return null;
        const littleEndian = byteOrder === 1;
        const pointType = view.getUint32(1, littleEndian);
        const hasSrid = pointType === 0x20000001;
        if (pointType !== 1 && !hasSrid) return null;

        const offset = hasSrid ? 9 : 5;
        if (view.byteLength !== offset + 16) return null;
        if (hasSrid && view.getUint32(5, littleEndian) !== 4326) return null;

        const lng = view.getFloat64(offset, littleEndian);
        const lat = view.getFloat64(offset + 8, littleEndian);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
            return null;
        }
        return { lng, lat };
    }

}
