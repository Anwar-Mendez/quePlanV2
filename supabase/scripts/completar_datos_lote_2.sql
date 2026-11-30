-- Coordenadas y sucursales confirmadas por el integrante del equipo.
BEGIN;
DO $guard$ BEGIN
 IF (SELECT count(*) FROM public.lugares WHERE id IN ('40a613b2-bc21-4f17-a711-68b965e69a01'::uuid,'40a613b2-bc21-4f17-a711-68b965e69a02'::uuid,'40a613b2-bc21-4f17-a711-68b965e69a03'::uuid,'40a613b2-bc21-4f17-a711-68b965e69a04'::uuid,'40a613b2-bc21-4f17-a711-68b965e69a05'::uuid,'40a613b2-bc21-4f17-a711-68b965e69a06'::uuid))<>6 THEN RAISE EXCEPTION 'Faltan registros preparados del lote 2'; END IF;
END $guard$;
UPDATE public.lugares l SET ubicacion=extensions.ST_SetSRID(extensions.ST_MakePoint(v.lon,v.lat),4326)::extensions.geography
FROM (VALUES ('40a613b2-bc21-4f17-a711-68b965e69a01'::uuid,21.121325533198576,-86.84394284417817),
('40a613b2-bc21-4f17-a711-68b965e69a02'::uuid,21.15689019357104,-86.84182458465745),
('40a613b2-bc21-4f17-a711-68b965e69a03'::uuid,21.161641477562682,-86.80820608465743),
('40a613b2-bc21-4f17-a711-68b965e69a04'::uuid,21.138773806864897,-86.84386687116437),
('40a613b2-bc21-4f17-a711-68b965e69a05'::uuid,21.120688758274092,-86.84447768465743),
('40a613b2-bc21-4f17-a711-68b965e69a06'::uuid,21.11859141021354,-86.83110439125699)) v(id,lat,lon) WHERE l.id=v.id;
UPDATE public.lugares SET direccion='Calle Luciérnaga Supermanzana 500, Arboledas, 77533 Cancún, Q.R.', precio_min_mxn=100,precio_max_mxn=200,descripcion='Establecimiento físico de comida rápida especializado en banderillas coreanas y bebidas. Consumo estimado de 100 a 200 MXN por persona.' WHERE id='40a613b2-bc21-4f17-a711-68b965e69a04'::uuid;
COMMIT;
