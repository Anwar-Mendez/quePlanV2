-- Privilegios explícitos del servidor y retención acotada de trabajos terminados.
-- La búsqueda híbrida es SECURITY INVOKER y depende de que service_role pueda
-- ejecutar V2 y leer el catálogo; no depender de privilegios por defecto del rol.
BEGIN;

SET LOCAL lock_timeout = '5s';

GRANT SELECT ON TABLE
  public.lugares, public.categorias, public.etiquetas,
  public.lugar_categoria, public.lugar_etiqueta, public.imagenes_lugar
TO service_role;

GRANT EXECUTE ON FUNCTION
  public.buscar_lugares_v2(text,text,text,text,integer,integer,integer)
TO service_role;

-- Evita que la tabla de trabajos crezca sin límite. Solo se purgan trabajos
-- terminados hace más de 30 días; los pendientes/procesando y la cola se conservan.
CREATE INDEX IF NOT EXISTS trabajos_embeddings_terminado_idx
  ON public.trabajos_embeddings (terminado_en)
  WHERE estado IN ('completado','error','omitido');

CREATE OR REPLACE FUNCTION public.despachar_embeddings(p_url text) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE item record; token text; n integer:=0; job_id uuid;
BEGIN
 IF p_url !~ '^https://[a-z0-9]+\.supabase\.co/functions/v1/generar-embedding-lugar$' THEN RAISE EXCEPTION 'URL no permitida'; END IF;
 IF NOT pg_try_advisory_xact_lock(48276021) THEN RETURN 0; END IF;
 DELETE FROM public.trabajos_embeddings
 WHERE estado IN ('completado','error','omitido')
   AND terminado_en < now() - interval '30 days';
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

REVOKE ALL ON FUNCTION public.despachar_embeddings(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.despachar_embeddings(text) TO service_role;

COMMENT ON FUNCTION public.despachar_embeddings(text) IS
  'Despacha hasta 6 trabajos, purga terminados con más de 30 días y reintenta con backoff hasta 5 intentos.';

COMMIT;
