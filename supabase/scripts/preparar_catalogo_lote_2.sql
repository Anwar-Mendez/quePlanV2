-- Preparación de lote 2. No publicar hasta completar QA, precios, coordenadas y fotos autorizadas.
BEGIN;
DO $guard$ BEGIN
 IF EXISTS(SELECT 1 FROM public.lugares l JOIN (VALUES ('40a613b2-bc21-4f17-a711-68b965e69a01'::uuid,'Bromelia Cancún'),('40a613b2-bc21-4f17-a711-68b965e69a02'::uuid,'18CEROSEIS'),('40a613b2-bc21-4f17-a711-68b965e69a03'::uuid,'Alynea'),('40a613b2-bc21-4f17-a711-68b965e69a04'::uuid,'Mixao banderillas coreanas'),('40a613b2-bc21-4f17-a711-68b965e69a05'::uuid,'RAI Udon Cancún'),('40a613b2-bc21-4f17-a711-68b965e69a06'::uuid,'Parque Cancún')) v(id,nombre) ON lower(l.nombre)=lower(v.nombre) WHERE l.id<>v.id) THEN RAISE EXCEPTION 'Lugar duplicado'; END IF;
END $guard$;
DO $guard$ BEGIN
IF EXISTS(SELECT 1 FROM public.lugares l JOIN (VALUES ('40a613b2-bc21-4f17-a711-68b965e69a01'::uuid,'Bromelia Cancún'),('40a613b2-bc21-4f17-a711-68b965e69a02'::uuid,'18CEROSEIS'),('40a613b2-bc21-4f17-a711-68b965e69a03'::uuid,'Alynea'),('40a613b2-bc21-4f17-a711-68b965e69a04'::uuid,'Mixao banderillas coreanas'),('40a613b2-bc21-4f17-a711-68b965e69a05'::uuid,'RAI Udon Cancún'),('40a613b2-bc21-4f17-a711-68b965e69a06'::uuid,'Parque Cancún')) v(id,nombre) ON l.id=v.id WHERE l.nombre<>v.nombre) THEN RAISE EXCEPTION 'UUID ocupado por otro lugar: revisar'; END IF;
END $guard$;
INSERT INTO public.lugares(id,nombre,descripcion,direccion,ubicacion,precio_min_mxn,precio_max_mxn,horarios_texto,publico_objetivo,activo)
VALUES ('40a613b2-bc21-4f17-a711-68b965e69a01','Bromelia Cancún','Desayunos y brunch de cocina mexicana, chilaquiles, omelettes y café. Adecuado para desayunar y conversar.','Av. Huayacán 313-04, Plaza Murano, Cancún',NULL,250,400,'08:00–16:00 (confirmar)','ambos',false),
('40a613b2-bc21-4f17-a711-68b965e69a02','18CEROSEIS','Cafetería de desayunos, chilaquiles, pan francés, bebidas de café y matcha. Plan de convivencia informal.','Av. Puertos 8, 77508 Cancún',NULL,180,350,'08:00–22:00 (confirmar)','ambos',false),
('40a613b2-bc21-4f17-a711-68b965e69a03','Alynea','Bar de té, matcha y bebidas herbales con opciones de sándwiches. Parada para conversar durante un paseo por la plaza.','Marina Puerto Cancún, planta alta, área de comida, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.8084,21.1613),4326)::extensions.geography,100,400,'11:00–21:00 según plaza; confirmar','ambos',false),
('40a613b2-bc21-4f17-a711-68b965e69a04','Mixao banderillas coreanas','Comida rápida especializada en banderillas coreanas y bebidas. Confirmar el punto de venta y disponibilidad antes de acudir.','Calle Luciérnaga, SM 500, Arboledas, Cancún',NULL,NULL,NULL,NULL,'ambos',false),
('40a613b2-bc21-4f17-a711-68b965e69a05','RAI Udon Cancún','Restaurante japonés de udon artesanal, curry, tempura y otros platos japoneses. Consultar disponibilidad del menú.','Av. Huayacán, SM 313 MZ 244, Plaza Aura, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.8456,21.1184),4326)::extensions.geography,250,600,'Mar–dom 13:00–21:30 (confirmar)','ambos',false),
('40a613b2-bc21-4f17-a711-68b965e69a06','Parque Cancún','Parque urbano dentro del área de protección Manglares de Nichupté, con jardines, senderos y espacios recreativos. Acceso gratuito; llevar agua y alimentos preparados, sin mascotas.','Acceso por Blvd. Luis Donaldo Colosio, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.8302154,21.1179122),4326)::extensions.geography,0,0,'Mar–sáb 07:00–18:30; dom 07:00–17:30; lun cerrado','ambos',false)
ON CONFLICT(id) DO NOTHING;
INSERT INTO public.lugar_categoria(lugar_id,categoria_id)
SELECT v.id::uuid,c.id FROM (VALUES ('40a613b2-bc21-4f17-a711-68b965e69a01','cafeterias'),('40a613b2-bc21-4f17-a711-68b965e69a02','cafeterias'),('40a613b2-bc21-4f17-a711-68b965e69a03','cafeterias'),('40a613b2-bc21-4f17-a711-68b965e69a04','restaurantes'),('40a613b2-bc21-4f17-a711-68b965e69a05','restaurantes'),('40a613b2-bc21-4f17-a711-68b965e69a06','naturaleza-aventura')) v(id,slug)
JOIN public.categorias c ON c.slug=v.slug ON CONFLICT DO NOTHING;
INSERT INTO public.lugar_etiqueta(lugar_id,etiqueta_id)
SELECT v.id::uuid,e.id FROM (VALUES ('40a613b2-bc21-4f17-a711-68b965e69a01','comer-conversar'),('40a613b2-bc21-4f17-a711-68b965e69a02','comer-conversar'),('40a613b2-bc21-4f17-a711-68b965e69a03','comer-conversar'),('40a613b2-bc21-4f17-a711-68b965e69a04','comer-conversar'),('40a613b2-bc21-4f17-a711-68b965e69a05','comer-conversar'),('40a613b2-bc21-4f17-a711-68b965e69a06','relajarse')) v(id,intencion)
JOIN public.etiquetas e ON (e.tipo='intencion' AND e.slug=v.intencion) OR (e.tipo='compania' AND e.slug IN ('amigos','pareja'))
ON CONFLICT DO NOTHING;
COMMIT;
