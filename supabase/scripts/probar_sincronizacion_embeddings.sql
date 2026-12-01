-- Administrador, entorno con al menos un embedding real y una categoría/etiqueta.
-- Prueba transaccional: no persiste datos de QA.
BEGIN;
DO $test$
DECLARE p uuid:=gen_random_uuid(); rev uuid; old_rev uuid; j uuid; v extensions.vector; c uuid; e uuid;
BEGIN
 SELECT embedding INTO v FROM public.embeddings_lugar
 WHERE extensions.vector_dims(embedding)=384 LIMIT 1;
 SELECT id INTO c FROM public.categorias ORDER BY id LIMIT 1;
 SELECT id INTO e FROM public.etiquetas ORDER BY id LIMIT 1;
 IF v IS NULL OR c IS NULL OR e IS NULL THEN RAISE EXCEPTION 'faltan datos seed'; END IF;
 INSERT INTO public.lugares(id,nombre,descripcion,activo) VALUES(p,'QA transaccional','Prueba de sincronización',true);
 SELECT revision INTO rev FROM public.cola_embeddings WHERE lugar_id=p;
 IF rev IS NULL THEN RAISE EXCEPTION 'alta sin cola'; END IF;
 UPDATE public.lugares SET precio_min_mxn=100,precio_max_mxn=200 WHERE id=p;
 IF (SELECT revision FROM public.cola_embeddings WHERE lugar_id=p) IS DISTINCT FROM rev THEN RAISE EXCEPTION 'precio invalida'; END IF;
 INSERT INTO public.lugar_categoria(lugar_id,categoria_id) VALUES(p,c);
 SELECT revision INTO old_rev FROM public.cola_embeddings WHERE lugar_id=p;
 IF old_rev=rev THEN RAISE EXCEPTION 'categoria no invalida'; END IF;
 INSERT INTO public.lugar_etiqueta(lugar_id,etiqueta_id) VALUES(p,e);
 SELECT revision INTO rev FROM public.cola_embeddings WHERE lugar_id=p;
 IF old_rev=rev THEN RAISE EXCEPTION 'etiqueta no invalida'; END IF;
 INSERT INTO public.trabajos_embeddings(lugar_id,token_hash,revision_sync,estado) VALUES(p,encode(extensions.gen_random_bytes(32),'hex'),rev,'procesando') RETURNING id INTO j;
 UPDATE public.lugares SET descripcion='Texto actualizado' WHERE id=p;
 IF public.finalizar_embedding_sync(j,p,rev,repeat('a',64),v) THEN RAISE EXCEPTION 'revision antigua aceptada'; END IF;
 SELECT revision INTO rev FROM public.cola_embeddings WHERE lugar_id=p;
 INSERT INTO public.trabajos_embeddings(lugar_id,token_hash,revision_sync,estado) VALUES(p,encode(extensions.gen_random_bytes(32),'hex'),rev,'procesando') RETURNING id INTO j;
 IF NOT public.finalizar_embedding_sync(j,p,rev,repeat('b',64),v) THEN RAISE EXCEPTION 'publicacion valida rechazada'; END IF;
 IF EXISTS(SELECT 1 FROM public.cola_embeddings WHERE lugar_id=p) THEN RAISE EXCEPTION 'cola no vaciada'; END IF;
 UPDATE public.lugares SET nombre='QA editado' WHERE id=p;
 IF (SELECT fuente_hash FROM public.embeddings_lugar WHERE lugar_id=p) IS NOT NULL THEN RAISE EXCEPTION 'hash obsoleto'; END IF;
 UPDATE public.lugares SET activo=false WHERE id=p;
 IF EXISTS(SELECT 1 FROM public.embeddings_lugar WHERE lugar_id=p) OR EXISTS(SELECT 1 FROM public.cola_embeddings WHERE lugar_id=p) THEN RAISE EXCEPTION 'desactivacion incompleta'; END IF;
 UPDATE public.lugares SET activo=true WHERE id=p;
 IF NOT EXISTS(SELECT 1 FROM public.cola_embeddings WHERE lugar_id=p) THEN RAISE EXCEPTION 'reactivacion sin cola'; END IF;
 DELETE FROM public.lugares WHERE id=p;
 IF EXISTS(SELECT 1 FROM public.cola_embeddings WHERE lugar_id=p) OR EXISTS(SELECT 1 FROM public.trabajos_embeddings WHERE lugar_id=p) THEN RAISE EXCEPTION 'cascade incompleto'; END IF;
END $test$;
SELECT 'QA transaccional OK' AS resultado;
ROLLBACK;
