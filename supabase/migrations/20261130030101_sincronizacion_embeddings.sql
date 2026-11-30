-- Queue with revision per place; invalidation is transactional.
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE TABLE public.cola_embeddings (
 lugar_id uuid PRIMARY KEY REFERENCES public.lugares(id) ON DELETE CASCADE,
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 intentos integer NOT NULL DEFAULT 0 CHECK(intentos>=0),
 siguiente_en timestamptz NOT NULL DEFAULT now(),
 cambiado_en timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.cola_embeddings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cola_embeddings FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.cola_embeddings TO service_role;
ALTER TABLE public.trabajos_embeddings ADD COLUMN revision_sync uuid;

CREATE FUNCTION public.invalidar_embedding(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE active boolean;
BEGIN
 SELECT activo INTO active FROM public.lugares WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 IF active THEN
  INSERT INTO public.cola_embeddings(lugar_id) VALUES(p_id)
  ON CONFLICT(lugar_id) DO UPDATE SET revision=gen_random_uuid(),intentos=0,siguiente_en=now(),cambiado_en=now();
  UPDATE public.embeddings_lugar SET fuente_hash=NULL WHERE lugar_id=p_id;
 ELSE
  DELETE FROM public.cola_embeddings WHERE lugar_id=p_id;
  DELETE FROM public.embeddings_lugar WHERE lugar_id=p_id;
 END IF;
 UPDATE public.trabajos_embeddings SET estado='error',error_codigo='source_changed',terminado_en=now()
 WHERE lugar_id=p_id AND estado IN ('pendiente','procesando');
END; $$;
CREATE FUNCTION public.encolar_cambio_lugar() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN PERFORM public.invalidar_embedding(NEW.id);
 ELSIF ROW(NEW.nombre,NEW.descripcion,NEW.direccion,NEW.publico_objetivo,NEW.activo)
 IS DISTINCT FROM ROW(OLD.nombre,OLD.descripcion,OLD.direccion,OLD.publico_objetivo,OLD.activo)
 THEN PERFORM public.invalidar_embedding(NEW.id); END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER sincronizar_embedding_lugar AFTER INSERT OR UPDATE ON public.lugares
FOR EACH ROW EXECUTE FUNCTION public.encolar_cambio_lugar();
CREATE FUNCTION public.encolar_cambio_relacion() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN PERFORM public.invalidar_embedding(OLD.lugar_id); RETURN OLD; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
  IF OLD.lugar_id<>NEW.lugar_id THEN PERFORM public.invalidar_embedding(OLD.lugar_id); END IF;
 END IF;
 PERFORM public.invalidar_embedding(NEW.lugar_id); RETURN NEW;
END; $$;
CREATE TRIGGER sincronizar_embedding_categoria AFTER INSERT OR UPDATE OR DELETE ON public.lugar_categoria
FOR EACH ROW EXECUTE FUNCTION public.encolar_cambio_relacion();
CREATE TRIGGER sincronizar_embedding_etiqueta AFTER INSERT OR UPDATE OR DELETE ON public.lugar_etiqueta
FOR EACH ROW EXECUTE FUNCTION public.encolar_cambio_relacion();
CREATE FUNCTION public.encolar_cambio_taxonomia() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE place_id uuid;
BEGIN
 IF NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='categorias' THEN
  FOR place_id IN SELECT lugar_id FROM public.lugar_categoria WHERE categoria_id=NEW.id ORDER BY lugar_id
  LOOP PERFORM public.invalidar_embedding(place_id); END LOOP;
 ELSE
  FOR place_id IN SELECT lugar_id FROM public.lugar_etiqueta WHERE etiqueta_id=NEW.id ORDER BY lugar_id
  LOOP PERFORM public.invalidar_embedding(place_id); END LOOP;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER sincronizar_nombre_categoria AFTER UPDATE OF nombre,slug ON public.categorias
FOR EACH ROW EXECUTE FUNCTION public.encolar_cambio_taxonomia();
CREATE TRIGGER sincronizar_nombre_etiqueta AFTER UPDATE OF nombre,slug,tipo ON public.etiquetas
FOR EACH ROW EXECUTE FUNCTION public.encolar_cambio_taxonomia();

-- Serialize dispatchers; retry with exponential backoff and a maximum of five attempts.
CREATE FUNCTION public.despachar_embeddings(p_url text) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE item record; token text; n integer:=0; job_id uuid;
BEGIN
 IF p_url !~ '^https://[a-z0-9]+\.supabase\.co/functions/v1/generar-embedding-lugar$' THEN RAISE EXCEPTION 'URL no permitida'; END IF;
 IF NOT pg_try_advisory_xact_lock(48276021) THEN RETURN 0; END IF;
 UPDATE public.trabajos_embeddings SET estado='error',error_codigo='expired',terminado_en=now()
 WHERE estado IN ('pendiente','procesando') AND vence_en<now();
 FOR item IN SELECT q.lugar_id,q.revision,q.intentos FROM public.cola_embeddings q
 WHERE q.intentos<5 AND q.siguiente_en<=now()
 AND NOT EXISTS(SELECT 1 FROM public.trabajos_embeddings t WHERE t.lugar_id=q.lugar_id AND t.estado IN ('pendiente','procesando'))
 ORDER BY q.siguiente_en,q.lugar_id LIMIT 6 FOR UPDATE OF q SKIP LOCKED
 LOOP
  token:=encode(extensions.gen_random_bytes(32),'hex'); job_id:=NULL;
  INSERT INTO public.trabajos_embeddings(lugar_id,token_hash,revision_sync)
  VALUES(item.lugar_id,encode(extensions.digest(token,'sha256'),'hex'),item.revision)
  ON CONFLICT DO NOTHING RETURNING id INTO job_id;
  IF job_id IS NOT NULL THEN
   UPDATE public.cola_embeddings SET intentos=intentos+1,
    siguiente_en=now()+make_interval(mins=>power(2,item.intentos)::integer)
   WHERE lugar_id=item.lugar_id;
   PERFORM net.http_post(url=>p_url,headers=>jsonb_build_object('Content-Type','application/json','x-job-token',token),body=>'{}'::jsonb,timeout_milliseconds=>120000);
   n:=n+1;
  END IF;
 END LOOP;
 RETURN n;
END; $$;
CREATE FUNCTION public.reclamar_trabajo_embedding_v2(p_hash text)
RETURNS TABLE(id uuid,lugar_id uuid,revision_sync uuid)
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$
 UPDATE public.trabajos_embeddings t SET estado='procesando'
 WHERE t.token_hash=p_hash AND t.estado='pendiente' AND t.vence_en>now()
 AND t.revision_sync IS NOT NULL
 RETURNING t.id,t.lugar_id,t.revision_sync;
$$;
-- Publish and acknowledge atomically. A changed revision cannot publish a stale vector.
CREATE FUNCTION public.finalizar_embedding_sync(p_job uuid,p_id uuid,p_revision uuid,p_hash text,p_vector extensions.vector)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE active boolean; rev uuid;
BEGIN
 SELECT activo INTO active FROM public.lugares WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR NOT active THEN RETURN false; END IF;
 SELECT revision INTO rev FROM public.cola_embeddings WHERE lugar_id=p_id FOR UPDATE;
 IF NOT FOUND OR rev IS DISTINCT FROM p_revision THEN RETURN false; END IF;
 PERFORM 1 FROM public.trabajos_embeddings WHERE id=p_job AND lugar_id=p_id AND revision_sync=p_revision AND estado='procesando' AND vence_en>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_hash IS NULL OR length(p_hash)<>64 OR p_vector IS NULL OR extensions.vector_dims(p_vector)<>384 OR extensions.vector_norm(p_vector)<=0 THEN RAISE EXCEPTION 'Vector invalido'; END IF;
 INSERT INTO public.embeddings_lugar(lugar_id,embedding,modelo,fuente_hash,actualizado_en)
 VALUES(p_id,p_vector,'gte-small',p_hash,now())
 ON CONFLICT(lugar_id) DO UPDATE SET embedding=excluded.embedding,modelo=excluded.modelo,fuente_hash=excluded.fuente_hash,actualizado_en=excluded.actualizado_en;
 UPDATE public.trabajos_embeddings SET estado='completado',terminado_en=now(),error_codigo=NULL WHERE id=p_job;
 DELETE FROM public.cola_embeddings WHERE lugar_id=p_id AND revision=p_revision;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.invalidar_embedding(uuid),public.encolar_cambio_lugar(),public.encolar_cambio_relacion(),public.encolar_cambio_taxonomia(),public.despachar_embeddings(text),public.reclamar_trabajo_embedding_v2(text),public.finalizar_embedding_sync(uuid,uuid,uuid,text,extensions.vector) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.invalidar_embedding(uuid),public.encolar_cambio_lugar(),public.encolar_cambio_relacion(),public.encolar_cambio_taxonomia(),public.despachar_embeddings(text),public.reclamar_trabajo_embedding_v2(text),public.finalizar_embedding_sync(uuid,uuid,uuid,text,extensions.vector) TO service_role;
-- Seed only missing or invalid records.
INSERT INTO public.cola_embeddings(lugar_id)
SELECT l.id FROM public.lugares l LEFT JOIN public.embeddings_lugar e ON e.lugar_id=l.id AND e.modelo='gte-small' AND e.fuente_hash IS NOT NULL
WHERE l.activo AND e.lugar_id IS NULL ON CONFLICT DO NOTHING;
