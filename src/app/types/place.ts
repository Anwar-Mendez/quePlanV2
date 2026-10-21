import type { Review } from './review';

export type PlaceIllustration = 'warm' | 'cool' | 'green';

export interface Place {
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
