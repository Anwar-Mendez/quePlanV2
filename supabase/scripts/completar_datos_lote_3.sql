-- Coordenadas y tarifas confirmadas por el equipo 30-nov-2026.
BEGIN;
DO $guard$ BEGIN
IF (SELECT count(*) FROM public.lugares WHERE id IN ('40a613b3-bc21-4f17-a711-68b965e69a01'::uuid,'40a613b3-bc21-4f17-a711-68b965e69a02'::uuid,'40a613b3-bc21-4f17-a711-68b965e69a03'::uuid,'40a613b3-bc21-4f17-a711-68b965e69a04'::uuid,'40a613b3-bc21-4f17-a711-68b965e69a05'::uuid,'40a613b3-bc21-4f17-a711-68b965e69a06'::uuid))<>6 THEN RAISE EXCEPTION 'Faltan registros del lote 3'; END IF;
END $guard$;
UPDATE public.lugares l SET ubicacion=extensions.ST_SetSRID(extensions.ST_MakePoint(v.lng,v.lat),4326)::extensions.geography FROM (VALUES
('40a613b3-bc21-4f17-a711-68b965e69a01'::uuid,21.14827022196165,-86.82198865767128),
('40a613b3-bc21-4f17-a711-68b965e69a02'::uuid,21.109656299391542,-86.76431237116435),
('40a613b3-bc21-4f17-a711-68b965e69a03'::uuid,21.169814856085498,-86.82714188280796),
('40a613b3-bc21-4f17-a711-68b965e69a04'::uuid,21.133911419182148,-86.83310942883563),
('40a613b3-bc21-4f17-a711-68b965e69a05'::uuid,21.194138551999227,-86.80602404232872),
('40a613b3-bc21-4f17-a711-68b965e69a06'::uuid,21.10409153483022,-86.76318718465743)
) v(id,lat,lng) WHERE l.id=v.id;
UPDATE public.lugares SET precio_min_mxn=400,precio_max_mxn=NULL,descripcion='Karting bajo techo con videojuegos proyectados sobre la pista. Desde 400 MXN por persona; el total depende de las carreras y la tarifa vigente. Consultar restricciones de altura y tarifas antes de acudir.' WHERE id='40a613b3-bc21-4f17-a711-68b965e69a01';
UPDATE public.lugares SET precio_min_mxn=0,precio_max_mxn=NULL,descripcion='Recinto cultural municipal con teatro, música y actividades artísticas. Ofrece funciones gratuitas y de pago; el costo depende de la cartelera.',horarios_texto='Según cartelera; consultar horarios y tarifas por función' WHERE id='40a613b3-bc21-4f17-a711-68b965e69a03';
UPDATE public.lugares SET direccion='Parque de la Equidad, punto de acceso confirmado por el equipo, Cancún',descripcion='Corredor urbano público con espacios para caminar y andar en bicicleta. Acceso gratuito; no incluye renta de equipo.' WHERE id='40a613b3-bc21-4f17-a711-68b965e69a04';
COMMIT;
