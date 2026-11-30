-- Lote 1: datos reales en preparación, nunca publicar sin portada y QA.
BEGIN;
DO $guard$ BEGIN
 IF EXISTS (SELECT 1 FROM public.lugares WHERE lower(nombre) IN ('playa delfines','playa langosta','parque ecológico estatal kabah','parque de las palapas','museo maya de cancún','zona arqueológica el rey') AND id NOT IN ('40a613b1-bc21-4f17-a711-68b965e69a01'::uuid,'40a613b1-bc21-4f17-a711-68b965e69a02'::uuid,'40a613b1-bc21-4f17-a711-68b965e69a03'::uuid,'40a613b1-bc21-4f17-a711-68b965e69a04'::uuid,'40a613b1-bc21-4f17-a711-68b965e69a05'::uuid,'40a613b1-bc21-4f17-a711-68b965e69a06'::uuid)) THEN RAISE EXCEPTION 'Nombre existente con otro UUID: revisar duplicados'; END IF;
END $guard$;
DO $guard$ BEGIN
IF EXISTS(SELECT 1 FROM public.lugares l JOIN (VALUES ('40a613b1-bc21-4f17-a711-68b965e69a01'::uuid,'Playa Delfines'),('40a613b1-bc21-4f17-a711-68b965e69a02'::uuid,'Playa Langosta'),('40a613b1-bc21-4f17-a711-68b965e69a03'::uuid,'Parque Ecológico Estatal Kabah'),('40a613b1-bc21-4f17-a711-68b965e69a04'::uuid,'Parque de las Palapas'),('40a613b1-bc21-4f17-a711-68b965e69a05'::uuid,'Museo Maya de Cancún'),('40a613b1-bc21-4f17-a711-68b965e69a06'::uuid,'Zona arqueológica El Rey')) v(id,nombre) ON l.id=v.id WHERE l.nombre<>v.nombre) THEN RAISE EXCEPTION 'UUID ocupado por otro lugar: revisar'; END IF;
END $guard$;
INSERT INTO public.lugares(id,nombre,descripcion,direccion,ubicacion,precio_min_mxn,precio_max_mxn,horarios_texto,publico_objetivo,activo)
VALUES
('40a613b1-bc21-4f17-a711-68b965e69a01','Playa Delfines','Playa pública con mirador y palapas. Acceso gratuito; comida y transporte no incluidos. Consultar las banderas de seguridad.','Blvd. Kukulcán km 17.5–18, Zona Hotelera, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.7786,21.062),4326)::extensions.geography,0,0,NULL,'ambos',false),
('40a613b1-bc21-4f17-a711-68b965e69a02','Playa Langosta','Playa pública de la bahía, adecuada para descansar y pasar tiempo al aire libre. Acceso gratuito; servicios y consumos opcionales aparte.','Blvd. Kukulcán km 5, Zona Hotelera, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.7817,21.1451),4326)::extensions.geography,0,0,NULL,'ambos',false),
('40a613b1-bc21-4f17-a711-68b965e69a03','Parque Ecológico Estatal Kabah','Reserva natural urbana con senderos para caminar y observar el entorno. Entrada gratuita.','Av. Kabah, SM 53, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.8391,21.1447),4326)::extensions.geography,0,0,'Consultar horario antes de acudir; referencia 06:00–18:00','ambos',false),
('40a613b1-bc21-4f17-a711-68b965e69a04','Parque de las Palapas','Plaza pública del centro con escenario, convivencia comunitaria y puestos de antojitos. Acceso gratuito; alimentos y artesanías aparte.','SM 22, centro de Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.82760105,21.16120735),4326)::extensions.geography,0,0,NULL,'ambos',false),
('40a613b1-bc21-4f17-a711-68b965e69a05','Museo Maya de Cancún','Museo de arqueología maya con acceso al sitio San Miguelito. Tarifa orientativa según nacionalidad; confirmar en taquilla. No incluye traslado.','Blvd. Kukulcán km 16.5, Zona Hotelera, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.777146,21.073851),4326)::extensions.geography,105,210,'Mar–dom, confirmar cierre y último acceso','ambos',false),
('40a613b1-bc21-4f17-a711-68b965e69a06','Zona arqueológica El Rey','Recorrido arqueológico por vestigios de un asentamiento maya de la costa. Cuota de acceso según nacionalidad; confirmar antes de visitar.','Blvd. Kukulcán km 18, Zona Hotelera, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.781475,21.061142),4326)::extensions.geography,80,145,'Lun–dom 08:00–17:00, último acceso 16:30 (confirmar)','ambos',false)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.lugar_categoria(lugar_id,categoria_id)
SELECT v.id::uuid,c.id FROM (VALUES ('40a613b1-bc21-4f17-a711-68b965e69a01','playas'),('40a613b1-bc21-4f17-a711-68b965e69a02','playas'),('40a613b1-bc21-4f17-a711-68b965e69a03','naturaleza-aventura'),('40a613b1-bc21-4f17-a711-68b965e69a04','experiencias-creativas'),('40a613b1-bc21-4f17-a711-68b965e69a05','experiencias-creativas'),('40a613b1-bc21-4f17-a711-68b965e69a06','experiencias-creativas')) v(id,slug) JOIN public.categorias c ON c.slug=v.slug
ON CONFLICT DO NOTHING;
INSERT INTO public.lugar_etiqueta(lugar_id,etiqueta_id)
SELECT v.id::uuid,e.id FROM (VALUES ('40a613b1-bc21-4f17-a711-68b965e69a01','relajarse'),('40a613b1-bc21-4f17-a711-68b965e69a02','relajarse'),('40a613b1-bc21-4f17-a711-68b965e69a03','relajarse'),('40a613b1-bc21-4f17-a711-68b965e69a04','relajarse'),('40a613b1-bc21-4f17-a711-68b965e69a05','crear-aprender'),('40a613b1-bc21-4f17-a711-68b965e69a06','crear-aprender')) v(id,intencion)
JOIN public.etiquetas e ON (e.tipo='intencion' AND e.slug=v.intencion) OR (e.tipo='compania' AND e.slug IN ('amigos','pareja'))
ON CONFLICT DO NOTHING;
COMMIT;
