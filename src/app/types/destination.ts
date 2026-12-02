export interface MapDestination {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

/** Lugar del catálogo señalado con un pin en el mapa. */
export interface PlaceMarker extends MapDestination {
  /** Categorías unidas por comas, para mostrar. */
  category: string;
  /** Nombres de las categorías, para filtrar. */
  categories: string[];
  minPrice: number | null;
  imageUrl: string | null;
}

