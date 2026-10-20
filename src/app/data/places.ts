import type { Place } from '../types/place';

export const trendingPlaces: Place[] = [
  {
    id: 'cafe-nomada',
    name: 'Café Nómada',
    category: 'Café de especialidad',
    description: 'Café de especialidad',
    rating: 4.9,
    reviews: 128,
    distanceKm: 1.2,
    illustration: 'warm',
  },
  {
    id: 'jardin-del-mar',
    name: 'Jardín del Mar',
    category: 'Naturaleza',
    description: 'Naturaleza y relax',
    rating: 4.8,
    reviews: 86,
    distanceKm: 2.1,
    illustration: 'green',
  },
];

export const recommendedPlaces: Place[] = [
  {
    id: 'mirador-de-los-suenos',
    name: 'Mirador de los sueños',
    category: 'Mirador',
    description: 'Vistas panorámicas',
    rating: 4.9,
    reviews: 54,
    distanceKm: 3.4,
    illustration: 'cool',
  },
];

export const filterOptions = ['Abierto ahora', 'Mejor valorados', 'Cafeterías', 'Restaurantes', 'Miradores'];
