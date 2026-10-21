export interface MapDestination {
  id: string;
  name: string;
  lat: number;
  lng: number;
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
