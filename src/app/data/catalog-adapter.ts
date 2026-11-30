import type { PlaceCatalog } from '../types/place';
import { getCatalogImageUrl, type CatalogPlace } from '../services/catalog.service';

/** Adapta únicamente datos verificables: sin inventar rating o distancia GPS. */
export interface CatalogCardPlace extends PlaceCatalog {
  priceLabel: string;
  imageUrl: string | null;
  imageUrls: string[];
  latitude: number | null;
  longitude: number | null;
}
export function toCatalogCardPlace(place: CatalogPlace): CatalogCardPlace {
  const minimum = place.precio_min_mxn;
  const maximum = place.precio_max_mxn;
  return {
    id: place.id,
    name: place.nombre,
    category: place.categorias.join(', ') || 'Lugar',
    description: place.descripcion || 'Sin descripción',
    tags: place.direccion,
    rating: 0,
    reviews: 0,
    distanceKm: 0,
    illustration: 'green',
    headline: place.nombre,
    longDescription: place.descripcion || 'Sin descripción',
    chips: place.categorias.length > 0 ? place.categorias : ['Lugar'],
    gallery: ['green'],
    reviewsList: [],
    imageUrl: getCatalogImageUrl(place.portada_ruta),
    imageUrls: place.imagenes_rutas.map(getCatalogImageUrl).filter((url): url is string => url !== null),
    latitude: place.latitud,
    longitude: place.longitud,
    priceLabel: minimum !== null && maximum !== null
      ? `${minimum}–${maximum} MXN por persona (estimado)`
      : minimum !== null ? `Desde ${minimum} MXN por persona (estimado)`
        : maximum !== null ? `Hasta ${maximum} MXN por persona (estimado)` : 'Precio no disponible',
  };
}
