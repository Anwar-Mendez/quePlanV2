-- Seed idempotente de lugares ficticios (SOLO DEMO)
INSERT INTO public.categorias (nombre,slug) VALUES ('Restaurantes','restaurantes'),('Cafeterías','cafeterias'),('Playas','playas') ON CONFLICT(slug) DO NOTHING;
INSERT INTO public.etiquetas(tipo,nombre,slug) VALUES ('compania','Pareja','pareja'),('compania','Amigos','amigos'),('intencion','Comer y conversar','comer-conversar'),('intencion','Relajarse','relajarse') ON CONFLICT(tipo,slug) DO NOTHING;
INSERT INTO public.lugares(id,nombre,descripcion,direccion,precio_min_mxn,precio_max_mxn,duracion_minutos,publico_objetivo,activo,es_demostracion) VALUES
('baf0f3ca-9ad4-4c0f-bf47-70b25af42a01','Café Brisa (DEMO)','Cafetería ficticia para probar conversaciones en pareja.','Ubicación ficticia, Cancún',180,310,90,'ambos',true,true),
('baf0f3ca-9ad4-4c0f-bf47-70b25af42a02','Mesa Coral (DEMO)','Restaurante ficticio para demostrar los filtros de presupuesto.','Ubicación ficticia, Cancún',250,390,100,'residente',true,true),
('baf0f3ca-9ad4-4c0f-bf47-70b25af42a03','Bistró Horizonte (DEMO)','Restaurante ficticio que supera el presupuesto del ejemplo.','Ubicación ficticia, Cancún',650,850,90,'ambos',true,true)
ON CONFLICT(id) DO NOTHING;
INSERT INTO public.lugar_categoria(lugar_id,categoria_id)
SELECT v.id::uuid,c.id FROM (VALUES
('baf0f3ca-9ad4-4c0f-bf47-70b25af42a01','cafeterias'),
('baf0f3ca-9ad4-4c0f-bf47-70b25af42a02','restaurantes'),
('baf0f3ca-9ad4-4c0f-bf47-70b25af42a03','restaurantes')) v(id,slug)
JOIN public.categorias c ON c.slug=v.slug ON CONFLICT DO NOTHING;
INSERT INTO public.lugar_etiqueta(lugar_id,etiqueta_id)
SELECT v.id::uuid,e.id FROM (VALUES
('baf0f3ca-9ad4-4c0f-bf47-70b25af42a01','compania','pareja'),
('baf0f3ca-9ad4-4c0f-bf47-70b25af42a01','intencion','comer-conversar'),
('baf0f3ca-9ad4-4c0f-bf47-70b25af42a02','compania','pareja'),
('baf0f3ca-9ad4-4c0f-bf47-70b25af42a02','intencion','comer-conversar'),
('baf0f3ca-9ad4-4c0f-bf47-70b25af42a03','compania','amigos')) v(id,tipo,slug)
JOIN public.etiquetas e ON e.tipo=v.tipo AND e.slug=v.slug ON CONFLICT DO NOTHING;
