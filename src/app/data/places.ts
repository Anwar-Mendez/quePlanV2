import type { Place } from '../types/place';

export const trendingPlaces: Place[] = [
  {
    id: 'cafe-nomada',
    name: 'Café Nómada',
    category: 'Café de especialidad',
    description: 'Café de especialidad',
    tags: 'Cafetería · Brunch',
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
    tags: 'Naturaleza · Relax',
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
    tags: 'Mirador · Vistas',
    rating: 4.9,
    reviews: 54,
    distanceKm: 3.4,
    illustration: 'cool',
  },
  {
    id: 'rincon-del-sol',
    name: 'Rincón del Sol',
    category: 'Terraza',
    description: 'Terraza al aire libre',
    tags: 'Terraza · Atardecer',
    rating: 4.8,
    reviews: 41,
    distanceKm: 1.8,
    illustration: 'warm',
  },
  {
    id: 'sendero-escondido',
    name: 'Sendero Escondido',
    category: 'Naturaleza',
    description: 'Caminata entre selva',
    tags: 'Naturaleza · Senderismo',
    rating: 4.8,
    reviews: 33,
    distanceKm: 4.2,
    illustration: 'cool',
  },
];

export const filterOptions = ['Abierto ahora', 'Mejor valorados', 'Cafeterías', 'Parques'];
