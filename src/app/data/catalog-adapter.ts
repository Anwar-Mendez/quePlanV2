import type { PlaceCardData } from '../types/place';
import { getCatalogImageUrl, type CatalogPlace } from '../services/catalog.service';

export function toCatalogCardPlace(place: CatalogPlace): PlaceCardData {
  const minimum = place.precio_min_mxn;
  const maximum = place.precio_max_mxn;
  return {
    id: place.id,
    name: place.nombre,
    category: place.categorias.join(', ') || 'Lugar',
    description: place.descripcion || 'Sin descripción',
    address: place.direccion,
    imageUrl: getCatalogImageUrl(place.portada_ruta),
    priceLabel: minimum !== null && maximum !== null
      ? `${minimum}–${maximum} MXN por persona (estimado)`
      : minimum !== null ? `Desde ${minimum} MXN por persona (estimado)`
        : maximum !== null ? `Hasta ${maximum} MXN por persona (estimado)` : 'Precio no disponible',
  };
}
