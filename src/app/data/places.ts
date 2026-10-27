import type { PlaceCatalog, PlaceIllustration } from '../types/place';
import type { Review } from '../types/review';

const MAX_GALLERY = 8;
const variants: PlaceIllustration[] = ['warm', 'cool', 'green'];

/** Genera la galería dummy alternando variantes, empezando por la del lugar. */
function buildGallery(first: PlaceIllustration, count = MAX_GALLERY): PlaceIllustration[] {
  const start = variants.indexOf(first);
  return Array.from({ length: Math.min(count, MAX_GALLERY) }, (_, i) => variants[(start + i) % variants.length]);
}

function buildReviews(placeId: string): Review[] {
  return [
    {
      id: `${placeId}-r1`,
      author: 'Mariana G.',
      rating: 5,
      text: '«Excelente ambiente, café delicioso y una atención muy cálida. Volveré pronto.»',
    },
    {
      id: `${placeId}-r2`,
      author: 'Luis R.',
      rating: 4,
      text: '«Un lugar tranquilo para trabajar o conversar. Muy recomendable.»',
    },
  ];
}

export const trendingPlaces: PlaceCatalog[] = [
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
    headline: 'Un rincón para desconectarte',
    longDescription:
      'Café de especialidad, brunch artesanal y una terraza acogedora llena de detalles.',
    chips: ['Cafetería', 'Brunch', 'Pet friendly'],
    gallery: buildGallery('warm'),
    reviewsList: buildReviews('cafe-nomada'),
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
    headline: 'Respira frente al mar',
    longDescription: 'Un jardín abierto con senderos sombreados, hamacas y vista directa al mar.',
    chips: ['Naturaleza', 'Relax', 'Familiar'],
    gallery: buildGallery('green'),
    reviewsList: buildReviews('jardin-del-mar'),
  },
];

export const recommendedPlaces: PlaceCatalog[] = [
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
    headline: 'La mejor vista de la ciudad',
    longDescription: 'Un mirador con vistas panorámicas, ideal para el atardecer y para fotografías.',
    chips: ['Mirador', 'Vistas', 'Atardecer'],
    gallery: buildGallery('cool'),
    reviewsList: buildReviews('mirador-de-los-suenos'),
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
    headline: 'Sol, brisa y buena compañía',
    longDescription: 'Una terraza al aire libre con cocina local y música suave al caer la tarde.',
    chips: ['Terraza', 'Atardecer', 'Pet friendly'],
    gallery: buildGallery('warm', 6),
    reviewsList: buildReviews('rincon-del-sol'),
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
    headline: 'Una caminata entre la selva',
    longDescription: 'Un sendero corto y poco conocido que termina en un cenote de agua cristalina.',
    chips: ['Naturaleza', 'Senderismo', 'Aventura'],
    gallery: buildGallery('cool', 5),
    reviewsList: buildReviews('sendero-escondido'),
  },
];

export const filterOptions = ['Abierto ahora', 'Mejor valorados', 'Cafeterías', 'Parques'];

const allPlaces = [...trendingPlaces, ...recommendedPlaces];

export function getAllPlaces(): PlaceCatalog[] {
  return allPlaces;
}

export function getPlaceById(id: string): PlaceCatalog | undefined {
  return allPlaces.find((place) => place.id === id);
}
