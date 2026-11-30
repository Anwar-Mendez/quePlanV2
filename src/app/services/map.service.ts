import type { PlaceMarker } from '../types/destination';
import PlacesService from './places.service';

const placesService = new PlacesService();

/** Lugares con `ubicacion`, convertidos a coordenadas para pintarlos como pines. */
export async function getPlaceMarkers(): Promise<PlaceMarker[]> {
  const places = await placesService.searchPlaces();
  return places.flatMap((place) => {
    const coordinates = placesService.parsePoint(place.ubicacion);
    if (!coordinates) return [];

    return [{
      id: place.id,
      name: place.nombre,
      category: place.categorias.map(({ nombre }) => nombre).join(', ') || 'Lugar',
      minPrice: place.precio_min_mxn,
      ...coordinates,
    }];
  });
}
