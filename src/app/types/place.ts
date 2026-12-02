import type { Category } from './category';
import type { Review } from './review';

export type PlaceIllustration = 'warm' | 'cool' | 'green';

/** Registro de la tabla `public.lugares`. */
export interface Place {
  id: string;
  nombre: string;
  descripcion: string;
  direccion: string;
  /** Punto PostGIS en hexadecimal (WKB); se decodifica con `parsePoint`. */
  ubicacion: string | null;
  precio_min_mxn: number | null;
  precio_max_mxn: number | null;
  duracion_minutos: number | null;
  horarios_texto: string | null;
  publico_objetivo: 'residente' | 'turista' | 'ambos';
  activo: boolean;
  creado_en: string;
  actualizado_en: string;
}

/** Forma que devuelve `PlacesService.searchPlaces` según su `select`. */
export type PlaceSummary = Pick<Place, 'id' | 'nombre' | 'ubicacion' | 'precio_min_mxn'> & {
  categorias: Pick<Category, 'nombre'>[];
  imagenes_lugar?: { ruta_storage: string; es_portada: boolean; orden: number }[];
};

export interface PlaceCatalog {
  id: string;
  name: string;
  category: string;
  description: string;
  tags: string;
  rating: number;
  reviews: number;
  distanceKm: number;
  illustration: PlaceIllustration;
  headline: string;
  longDescription: string;
  chips: string[];
  /** Imágenes dummy del carrusel (máximo 8). */
  gallery: PlaceIllustration[];
  reviewsList: Review[];
}
