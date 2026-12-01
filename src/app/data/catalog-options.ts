/** Opciones de filtro compartidas por las pantallas que consultan `buscar_lugares_v2`. */

/** Slugs de `public.categorias` con su etiqueta visible. */
export const CATALOG_CATEGORIES: ReadonlyArray<readonly [slug: string, label: string]> = [
  ['cafeterias', 'Cafeterías'],
  ['restaurantes', 'Restaurantes'],
  ['playas', 'Playas'],
  ['experiencias-creativas', 'Experiencias creativas'],
  ['naturaleza-aventura', 'Naturaleza y aventura'],
];

/**
 * Presupuesto máximo por persona en MXN. V2 aplica `precio_max_mxn <= p_presupuesto_max`
 * y excluye lugares sin precio registrado cuando el filtro está activo.
 */
export const BUDGET_OPTIONS: ReadonlyArray<readonly [maxBudget: number, label: string]> = [
  [200, 'Hasta $200'],
  [500, 'Hasta $500'],
  [1000, 'Hasta $1,000'],
];

/** Slugs de `public.etiquetas` tipo `intencion` que acepta la búsqueda. */
export const CATALOG_INTENTIONS: ReadonlyArray<readonly [slug: string, label: string]> = [
  ['comer-conversar', 'Comer y conversar'],
  ['relajarse', 'Relajarse'],
  ['crear-aprender', 'Crear y aprender'],
  ['explorar', 'Explorar'],
];

/** Slugs de `public.etiquetas` tipo `compania` que acepta la búsqueda. */
export const CATALOG_COMPANIONS: ReadonlyArray<readonly [slug: string, label: string]> = [
  ['pareja', 'Pareja'],
  ['amigos', 'Amigos'],
  ['solo', 'Solo'],
  ['familia', 'Familia'],
];

/** Valores de `p_publico_objetivo`; V2 incluye siempre los lugares para `ambos`. */
export const CATALOG_AUDIENCES: ReadonlyArray<readonly ['residente' | 'turista', string]> = [
  ['residente', 'Residente'],
  ['turista', 'Visitante'],
];
