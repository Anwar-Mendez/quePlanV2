import type { PlaceMarker } from '../types/destination';
import PlacesService from './places.service';
import { getCatalogImageUrl } from './catalog.service';

const placesService = new PlacesService();

/** Lugares con `ubicacion`, convertidos a coordenadas para pintarlos como pines. */
export async function getPlaceMarkers(): Promise<PlaceMarker[]> {
  const places = await placesService.searchPlaces();
  return places.flatMap((place) => {
    const coordinates = placesService.parsePoint(place.ubicacion);
    if (!coordinates) return [];

    const photos = [...(place.imagenes_lugar ?? [])].sort((a, b) =>
      Number(b.es_portada) - Number(a.es_portada) || a.orden - b.orden);
    const imageUrl = photos.map(photo => getCatalogImageUrl(photo.ruta_storage))
      .find((url): url is string => url !== null) ?? null;

    return [{
      id: place.id,
      name: place.nombre,
      category: place.categorias.map(({ nombre }) => nombre).join(', ') || 'Lugar',
      minPrice: place.precio_min_mxn,
      imageUrl,
      ...coordinates,
    }];
  });
}
