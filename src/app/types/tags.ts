/** Registro de la tabla `public.etiquetas`. */
export interface Tag {
  id: string;
  tipo: 'compania' | 'intencion' | 'ambiente';
  nombre: string;
  slug: string;
}
