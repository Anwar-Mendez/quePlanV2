-- Lote 1: datos reales en preparación, nunca publicar sin portada y QA.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TEMP TABLE catalog_batch (
  id, nombre, descripcion, direccion, ubicacion, precio_min_mxn,
  precio_max_mxn, horarios_texto, category_slug, intention_slug
) ON COMMIT DROP AS
VALUES
  ('40a613b1-bc21-4f17-a711-68b965e69a01'::uuid, 'Playa Delfines','Playa pública con mirador y palapas. Acceso gratuito; comida y transporte no incluidos. Consultar las banderas de seguridad.','Blvd. Kukulcán km 17.5–18, Zona Hotelera, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.7786,21.062),4326)::extensions.geography,0,0,NULL, 'playas', 'relajarse'),
  ('40a613b1-bc21-4f17-a711-68b965e69a02','Playa Langosta','Playa pública de la bahía, adecuada para descansar y pasar tiempo al aire libre. Acceso gratuito; servicios y consumos opcionales aparte.','Blvd. Kukulcán km 5, Zona Hotelera, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.7817,21.1451),4326)::extensions.geography,0,0,NULL, 'playas', 'relajarse'),
  ('40a613b1-bc21-4f17-a711-68b965e69a03','Parque Ecológico Estatal Kabah','Reserva natural urbana con senderos para caminar y observar el entorno. Entrada gratuita.','Av. Kabah, SM 53, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.8391,21.1447),4326)::extensions.geography,0,0,'Consultar horario antes de acudir; referencia 06:00–18:00', 'naturaleza-aventura', 'relajarse'),
  ('40a613b1-bc21-4f17-a711-68b965e69a04','Parque de las Palapas','Plaza pública del centro con escenario, convivencia comunitaria y puestos de antojitos. Acceso gratuito; alimentos y artesanías aparte.','SM 22, centro de Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.82760105,21.16120735),4326)::extensions.geography,0,0,NULL, 'experiencias-creativas', 'relajarse'),
  ('40a613b1-bc21-4f17-a711-68b965e69a05','Museo Maya de Cancún','Museo de arqueología maya con acceso al sitio San Miguelito. Tarifa orientativa según nacionalidad; confirmar en taquilla. No incluye traslado.','Blvd. Kukulcán km 16.5, Zona Hotelera, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.777146,21.073851),4326)::extensions.geography,105,210,'Mar–dom, confirmar cierre y último acceso', 'experiencias-creativas', 'crear-aprender'),
  ('40a613b1-bc21-4f17-a711-68b965e69a06','Zona arqueológica El Rey','Recorrido arqueológico por vestigios de un asentamiento maya de la costa. Cuota de acceso según nacionalidad; confirmar antes de visitar.','Blvd. Kukulcán km 18, Zona Hotelera, Cancún',extensions.ST_SetSRID(extensions.ST_MakePoint(-86.781475,21.061142),4326)::extensions.geography,80,145,'Lun–dom 08:00–17:00, último acceso 16:30 (confirmar)', 'experiencias-creativas', 'crear-aprender');

-- Serializa las escrituras de lugares entre la verificación y la inserción.
LOCK TABLE public.lugares IN SHARE ROW EXCLUSIVE MODE;

DO $guard$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.lugares l
    JOIN pg_temp.catalog_batch b ON lower(l.nombre) = lower(b.nombre)
    WHERE l.id <> b.id
  ) THEN
    RAISE EXCEPTION 'Nombre existente con otro UUID: revisar duplicados';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.lugares l
    JOIN pg_temp.catalog_batch b ON l.id = b.id
    WHERE l.nombre IS DISTINCT FROM b.nombre
  ) THEN
    RAISE EXCEPTION 'UUID ocupado por otro lugar: revisar';
  END IF;
END $guard$;

INSERT INTO public.lugares (
  id, nombre, descripcion, direccion, ubicacion, precio_min_mxn,
  precio_max_mxn, horarios_texto, publico_objetivo, activo
)
SELECT id, nombre, descripcion, direccion, ubicacion, precio_min_mxn,
  precio_max_mxn, horarios_texto, 'ambos', false
FROM pg_temp.catalog_batch
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.lugar_categoria (lugar_id, categoria_id)
SELECT b.id, c.id
FROM pg_temp.catalog_batch b
JOIN public.categorias c ON c.slug = b.category_slug
ON CONFLICT DO NOTHING;

INSERT INTO public.lugar_etiqueta (lugar_id, etiqueta_id)
SELECT b.id, e.id
FROM pg_temp.catalog_batch b
JOIN public.etiquetas e
  ON (e.tipo = 'intencion' AND e.slug = b.intention_slug)
  OR (e.tipo = 'compania' AND e.slug IN ('amigos', 'pareja'))
ON CONFLICT DO NOTHING;

COMMIT;
