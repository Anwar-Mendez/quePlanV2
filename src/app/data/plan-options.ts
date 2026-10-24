import { cafeOutline, compassOutline, heartOutline, leafOutline, peopleOutline, personOutline } from 'ionicons/icons';

export interface IconOption {
  label: string;
  icon: string;
}

export const profiles = ['Residente', 'Visitante'];

export const companions: IconOption[] = [
  { label: 'Solo', icon: personOutline },
  { label: 'Pareja', icon: heartOutline },
  { label: 'Amigos', icon: peopleOutline },
  { label: 'Familia', icon: peopleOutline },
];

export const intentions: IconOption[] = [
  { label: 'Comer y conversar', icon: cafeOutline },
  { label: 'Relajarte', icon: leafOutline },
  { label: 'Explorar', icon: compassOutline },
];

export const budgets = ['$150 – $400', '$400+'];

/** Complemento de "Adecuada para…" según la compañía elegida. */
export const companionPhrase: Record<string, string> = {
  Solo: 'ir solo',
  Pareja: 'ir en pareja',
  Amigos: 'ir con amigos',
  Familia: 'ir en familia',
};

/** Lugares de ejemplo (ids de data/places.ts) recomendados por intención, en orden de ranking. */
export const intentionPlaces: Record<string, string[]> = {
  'Comer y conversar': ['rincon-del-sol', 'cafe-nomada', 'mirador-de-los-suenos'],
  Relajarte: ['jardin-del-mar', 'rincon-del-sol', 'mirador-de-los-suenos'],
  Explorar: ['sendero-escondido', 'mirador-de-los-suenos', 'jardin-del-mar'],
};
