export type PlaceIllustration = 'warm' | 'cool' | 'green';

export interface Place {
  id: string;
  name: string;
  category: string;
  description: string;
  rating: number;
  reviews: number;
  distanceKm: number;
  illustration: PlaceIllustration;
}
