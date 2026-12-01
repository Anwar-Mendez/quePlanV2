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
