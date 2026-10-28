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
}

/** Comercio destacado en la página de mapa. */
export interface FeaturedBusiness {
  name: string;
  thumbLabel: string;
  meta: string;
  price: string;
  /** Lugar cuyo detalle se abre desde la ficha. */
  placeId: string;
}
