
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE public.perfiles (
 id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 tipo_usuario text NOT NULL DEFAULT 'residente' CHECK(tipo_usuario IN ('residente','turista')),
 creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.lugares (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 nombre text NOT NULL,
 descripcion text NOT NULL DEFAULT '',
 direccion text NOT NULL DEFAULT '',
 ubicacion extensions.geography(Point,4326),
 precio_min_mxn integer CHECK(precio_min_mxn>=0),
 precio_max_mxn integer CHECK(precio_max_mxn>=0),
 duracion_minutos integer CHECK(duracion_minutos>0),
 horarios_texto text,
 publico_objetivo text NOT NULL DEFAULT 'ambos' CHECK(publico_objetivo IN ('residente','turista','ambos')),
 activo boolean NOT NULL DEFAULT true,
 creado_en timestamptz NOT NULL DEFAULT now(),
 actualizado_en timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT lugares_precios_validos CHECK(precio_min_mxn IS NULL OR precio_max_mxn IS NULL OR precio_min_mxn<=precio_max_mxn)
);
CREATE INDEX lugares_ubicacion_gix ON public.lugares USING gist(ubicacion);
CREATE INDEX lugares_activos_idx ON public.lugares(activo,publico_objetivo);
CREATE TABLE public.categorias(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nombre text NOT NULL, slug text NOT NULL UNIQUE);
CREATE TABLE public.lugar_categoria(
 lugar_id uuid NOT NULL REFERENCES public.lugares(id) ON DELETE CASCADE,
 categoria_id uuid NOT NULL REFERENCES public.categorias(id) ON DELETE CASCADE,
 PRIMARY KEY(lugar_id,categoria_id)
);
CREATE INDEX lugar_categoria_categoria_idx ON public.lugar_categoria(categoria_id,lugar_id);
CREATE TABLE public.etiquetas(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tipo text NOT NULL CHECK(tipo IN ('compania','intencion','ambiente')),
 nombre text NOT NULL,
 slug text NOT NULL,
 UNIQUE(tipo,slug)
);
CREATE TABLE public.lugar_etiqueta(
 lugar_id uuid NOT NULL REFERENCES public.lugares(id) ON DELETE CASCADE,
 etiqueta_id uuid NOT NULL REFERENCES public.etiquetas(id) ON DELETE CASCADE,
 PRIMARY KEY(lugar_id,etiqueta_id)
);
CREATE INDEX lugar_etiqueta_etiqueta_idx ON public.lugar_etiqueta(etiqueta_id,lugar_id);
CREATE TABLE public.imagenes_lugar(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 lugar_id uuid NOT NULL REFERENCES public.lugares(id) ON DELETE CASCADE,
 ruta_storage text NOT NULL UNIQUE,
 es_portada boolean NOT NULL DEFAULT false,
 orden integer NOT NULL DEFAULT 0
);
CREATE INDEX imagenes_lugar_lugar_idx ON public.imagenes_lugar(lugar_id,orden);
CREATE UNIQUE INDEX imagenes_lugar_portada_unica_idx ON public.imagenes_lugar(lugar_id) WHERE es_portada=true;
CREATE TABLE public.favoritos(
 usuario_id uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
 lugar_id uuid NOT NULL REFERENCES public.lugares(id) ON DELETE CASCADE,
 creado_en timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(usuario_id,lugar_id)
);
CREATE INDEX favoritos_lugar_idx ON public.favoritos(lugar_id);
CREATE TABLE public.embeddings_lugar(
 lugar_id uuid PRIMARY KEY REFERENCES public.lugares(id) ON DELETE CASCADE,
 embedding extensions.vector(384) NOT NULL,
 modelo text NOT NULL,
 actualizado_en timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lugares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lugar_categoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.etiquetas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lugar_etiqueta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imagenes_lugar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favoritos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.embeddings_lugar ENABLE ROW LEVEL SECURITY;
CREATE POLICY perfiles_leer_propio ON public.perfiles FOR SELECT TO authenticated USING(id=(SELECT auth.uid()));
CREATE POLICY perfiles_crear_propio ON public.perfiles FOR INSERT TO authenticated WITH CHECK(id=(SELECT auth.uid()));
CREATE POLICY perfiles_actualizar_propio ON public.perfiles FOR UPDATE TO authenticated USING(id=(SELECT auth.uid())) WITH CHECK(id=(SELECT auth.uid()));
CREATE POLICY lugares_activos_publicos ON public.lugares FOR SELECT TO anon,authenticated USING(activo=true);
CREATE POLICY categorias_publicas ON public.categorias FOR SELECT TO anon,authenticated USING(true);
CREATE POLICY lugar_categoria_publica ON public.lugar_categoria FOR SELECT TO anon,authenticated USING(true);
CREATE POLICY etiquetas_publicas ON public.etiquetas FOR SELECT TO anon,authenticated USING(true);
CREATE POLICY lugar_etiqueta_publica ON public.lugar_etiqueta FOR SELECT TO anon,authenticated USING(true);
CREATE POLICY imagenes_publicas ON public.imagenes_lugar FOR SELECT TO anon,authenticated USING(true);
CREATE POLICY favoritos_leer_propios ON public.favoritos FOR SELECT TO authenticated USING(usuario_id=(SELECT auth.uid()));
CREATE POLICY favoritos_agregar_propios ON public.favoritos FOR INSERT TO authenticated WITH CHECK(usuario_id=(SELECT auth.uid()));
CREATE POLICY favoritos_borrar_propios ON public.favoritos FOR DELETE TO authenticated USING(usuario_id=(SELECT auth.uid()));
