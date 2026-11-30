-- Datos y autorización de fotografías confirmados por el equipo.
BEGIN;
DO $guard$ BEGIN
IF (SELECT count(*) FROM public.lugares WHERE id IN ('40a613b4-bc21-4f17-a711-68b965e69a01'::uuid,'40a613b4-bc21-4f17-a711-68b965e69a02'::uuid,'40a613b4-bc21-4f17-a711-68b965e69a03'::uuid,'40a613b4-bc21-4f17-a711-68b965e69a04'::uuid,'40a613b4-bc21-4f17-a711-68b965e69a05'::uuid,'40a613b4-bc21-4f17-a711-68b965e69a06'::uuid,'40a613b4-bc21-4f17-a711-68b965e69a07'::uuid))<>7 THEN RAISE EXCEPTION 'Faltan registros del lote 4'; END IF;
END $guard$;
UPDATE public.lugares l SET ubicacion=extensions.ST_SetSRID(extensions.ST_MakePoint(v.lng,v.lat),4326)::extensions.geography,precio_min_mxn=v.pmin,precio_max_mxn=v.pmax,descripcion=coalesce(v.descripcion,l.descripcion) FROM (VALUES
('40a613b4-bc21-4f17-a711-68b965e69a01'::uuid,21.14048351864521,-86.82456396931488,230,230,'Boliche, billar y otros juegos para convivir. Presupuesto orientativo de 230 MXN por persona; confirmar tarifa y extras.'),
('40a613b4-bc21-4f17-a711-68b965e69a02'::uuid,21.152583686439108,-86.83349698650693,0,NULL,'Centro cultural con talleres, exposiciones y actividades artísticas. Hay actividades gratuitas y otras de pago desde 300 MXN; consultar tarifas y cartelera.'),
('40a613b4-bc21-4f17-a711-68b965e69a03'::uuid,21.147100104485883,-86.81456481534255,0,0,NULL),
('40a613b4-bc21-4f17-a711-68b965e69a04'::uuid,21.143018822263443,-86.78316319999999,0,0,NULL),
('40a613b4-bc21-4f17-a711-68b965e69a05'::uuid,21.16620070843071,-86.82407731349308,100,200,NULL),
('40a613b4-bc21-4f17-a711-68b965e69a06'::uuid,21.169837131984394,-86.8340960865069,200,300,NULL),
('40a613b4-bc21-4f17-a711-68b965e69a07'::uuid,21.153255627243002,-86.83312017116437,70,70,'CERRADO TEMPORALMENTE POR REMODELACIÓN. Espacio de divulgación científica y astronomía. Precio habitual de referencia: 70 MXN por persona antes de la reapertura; confirmar precio y horario al reabrir. No visitar hasta nuevo aviso.')
) v(id,lat,lng,pmin,pmax,descripcion) WHERE l.id=v.id;
COMMIT;
