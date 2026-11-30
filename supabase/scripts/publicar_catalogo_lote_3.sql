-- Publicar solamente después de cargar las fotografías autorizadas y completar datos.
BEGIN;
CREATE TEMP TABLE lote3_publicacion(lugar_id uuid PRIMARY KEY,ruta text UNIQUE NOT NULL) ON COMMIT DROP;
INSERT INTO lote3_publicacion VALUES ('40a613b3-bc21-4f17-a711-68b965e69a01'::uuid,'battlekart-cancun.jpg'),('40a613b3-bc21-4f17-a711-68b965e69a02'::uuid,'acuario-interactivo.webp'),('40a613b3-bc21-4f17-a711-68b965e69a03'::uuid,'teatro-8-de-octubre.jpg'),('40a613b3-bc21-4f17-a711-68b965e69a04'::uuid,'parque-de-la-equidad.jpg'),('40a613b3-bc21-4f17-a711-68b965e69a05'::uuid,'playa-del-nino.jpg'),('40a613b3-bc21-4f17-a711-68b965e69a06'::uuid,'playa-marlin.jpg');
DO $guard$ BEGIN
IF (SELECT count(*) FROM lote3_publicacion v JOIN public.lugares l ON l.id=v.lugar_id JOIN storage.objects o ON o.bucket_id='imagenes-lugares' AND o.name=v.ruta WHERE o.metadata->>'mimetype' LIKE 'image/%' AND (o.metadata->>'size')::bigint>0 AND l.ubicacion IS NOT NULL AND l.precio_min_mxn>=0 AND (l.precio_max_mxn>=l.precio_min_mxn OR (l.precio_max_mxn IS NULL AND l.id IN ('40a613b3-bc21-4f17-a711-68b965e69a01'::uuid,'40a613b3-bc21-4f17-a711-68b965e69a03'::uuid))) AND EXISTS(SELECT 1 FROM public.lugar_categoria c WHERE c.lugar_id=l.id) AND EXISTS(SELECT 1 FROM public.lugar_etiqueta e WHERE e.lugar_id=l.id))<>6 THEN RAISE EXCEPTION 'Lote incompleto'; END IF;
IF EXISTS(SELECT 1 FROM lote3_publicacion v JOIN public.imagenes_lugar i ON i.ruta_storage=v.ruta WHERE i.lugar_id<>v.lugar_id) THEN RAISE EXCEPTION 'Imagen asociada a otro lugar'; END IF;
IF EXISTS(SELECT 1 FROM lote3_publicacion v JOIN public.imagenes_lugar i ON i.lugar_id=v.lugar_id WHERE i.es_portada AND i.ruta_storage<>v.ruta) THEN RAISE EXCEPTION 'Portada distinta existente'; END IF;
END $guard$;
INSERT INTO public.imagenes_lugar(lugar_id,ruta_storage,es_portada,orden) SELECT lugar_id,ruta,true,0 FROM lote3_publicacion ON CONFLICT(ruta_storage) DO UPDATE SET es_portada=true,orden=0;
UPDATE public.lugares l SET activo=true FROM lote3_publicacion v WHERE l.id=v.lugar_id AND NOT l.activo;
COMMIT;
