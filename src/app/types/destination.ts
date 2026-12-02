export interface MapDestination {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

/** Lugar del catálogo señalado con un pin en el mapa. */
export interface PlaceMarker extends MapDestination {
  category: string;
  minPrice: number | null;
  imageUrl: string | null;
}

