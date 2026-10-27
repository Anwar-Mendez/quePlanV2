import type { PlaceCatalog } from '../types/place';
import type { CatalogPlace } from '../services/catalog.service';

/** Adapta únicamente datos verificables: sin inventar rating o distancia GPS. */
export interface CatalogCardPlace extends PlaceCatalog {
  isDemo: boolean;
  priceLabel: string;
}
export function toCatalogCardPlace(place: CatalogPlace): CatalogCardPlace {
  const minimum = place.precio_min_mxn;
  const maximum = place.precio_max_mxn;
  return {
    id: place.id,
    name: place.nombre,
    category: place.categorias.join(', ') || 'Lugar',
    description: place.descripcion || 'Sin descripción',
    tags: place.es_demostracion ? 'Lugar ficticio · Demostración' : place.direccion,
    rating: 0,
    reviews: 0,
    distanceKm: 0,
    illustration: 'green',
    headline: place.nombre,
    longDescription: place.descripcion || 'Sin descripción',
    chips: place.categorias.length > 0 ? place.categorias : ['Lugar'],
    gallery: ['green'],
    reviewsList: [],
    isDemo: place.es_demostracion,
    priceLabel: minimum !== null && maximum !== null
      ? `$${minimum}–$${maximum} MXN (estimado)` : 'Precio no disponible',
  };
}
