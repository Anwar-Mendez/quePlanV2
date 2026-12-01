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

/** Slugs de Supabase para cada opción de Perfil (contrato `buscar_lugares_v2`). */
export const profileSlug: Record<string, 'residente' | 'turista'> = {
  Residente: 'residente',
  Visitante: 'turista',
};

export const companionSlug: Record<string, string> = {
  Solo: 'solo',
  Pareja: 'pareja',
  Amigos: 'amigos',
  Familia: 'familia',
};

export const intentionSlug: Record<string, string> = {
  'Comer y conversar': 'comer-conversar',
  Relajarte: 'relajarse',
  Explorar: 'explorar',
};

/** Rango por persona en MXN; V2 lo compara con `precio_max_mxn`. */
export const budgetRange: Record<string, { min?: number; max?: number }> = {
  '$150 – $400': { min: 150, max: 400 },
  '$400+': { min: 400 },
};
