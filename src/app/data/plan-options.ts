import {
  bulbOutline,
  cafeOutline,
  chatbubblesOutline,
  colorPaletteOutline,
  compassOutline,
  flowerOutline,
  heartOutline,
  homeOutline,
  leafOutline,
  peopleOutline,
  personOutline,
  restaurantOutline,
  sunnyOutline,
} from 'ionicons/icons';

/** Iconos de Perfil por slug; las etiquetas visibles viven en `catalog-options.ts`. */
export const CATEGORY_ICONS: Record<string, string> = {
  cafeterias: cafeOutline,
  restaurantes: restaurantOutline,
  playas: sunnyOutline,
  'experiencias-creativas': colorPaletteOutline,
  'naturaleza-aventura': leafOutline,
};

export const INTENTION_ICONS: Record<string, string> = {
  'comer-conversar': chatbubblesOutline,
  relajarse: flowerOutline,
  'crear-aprender': bulbOutline,
  explorar: compassOutline,
};

export const COMPANION_ICONS: Record<string, string> = {
  solo: personOutline,
  pareja: heartOutline,
  amigos: peopleOutline,
  familia: homeOutline,
};

/** Máximo de caracteres del texto libre de Perfil (la Edge Function admite hasta 300). */
export const PLAN_QUERY_MAX_LENGTH = 120;

/** Ideas sugeridas para el texto libre de la búsqueda híbrida. */
export const PLAN_QUERY_SUGGESTIONS: readonly string[] = [
  'playa',
  'mar',
  'desayuno',
  'atardecer',
  'museo',
  'café tranquilo',
];
