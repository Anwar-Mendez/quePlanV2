-- Las tablas hijas del catálogo solo exponen filas de lugares activos.
-- Antes usaban USING (true) y un lugar despublicado seguía mostrando sus
-- imágenes y relaciones a través de la Data API.
BEGIN;

SET LOCAL lock_timeout = '5s';

DROP POLICY IF EXISTS imagenes_publicas ON public.imagenes_lugar;
CREATE POLICY imagenes_publicas ON public.imagenes_lugar
  FOR SELECT TO anon, authenticated
  USING (EXISTS (
    SELECT 1 FROM public.lugares l
    WHERE l.id = imagenes_lugar.lugar_id AND l.activo = true
  ));

DROP POLICY IF EXISTS lugar_categoria_publica ON public.lugar_categoria;
CREATE POLICY lugar_categoria_publica ON public.lugar_categoria
  FOR SELECT TO anon, authenticated
  USING (EXISTS (
    SELECT 1 FROM public.lugares l
    WHERE l.id = lugar_categoria.lugar_id AND l.activo = true
  ));

DROP POLICY IF EXISTS lugar_etiqueta_publica ON public.lugar_etiqueta;
CREATE POLICY lugar_etiqueta_publica ON public.lugar_etiqueta
  FOR SELECT TO anon, authenticated
  USING (EXISTS (
    SELECT 1 FROM public.lugares l
    WHERE l.id = lugar_etiqueta.lugar_id AND l.activo = true
  ));

COMMIT;
