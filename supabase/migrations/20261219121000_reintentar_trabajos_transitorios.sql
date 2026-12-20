-- Los fallos transitorios del worker (inferencia caída, 5xx de PostgREST) no deben
-- consumir uno de los cinco intentos: se reprograman con un cupo propio y backoff.
BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE public.cola_embeddings
  ADD COLUMN IF NOT EXISTS reintentos_transitorios integer NOT NULL DEFAULT 0
  CHECK (reintentos_transitorios >= 0);

-- Una revisión nueva reinicia también el cupo de fallos transitorios.
CREATE OR REPLACE FUNCTION public.invalidar_embedding(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE active boolean;
BEGIN
 SELECT activo INTO active FROM public.lugares WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 IF active THEN
  INSERT INTO public.cola_embeddings(lugar_id) VALUES(p_id)
  ON CONFLICT(lugar_id) DO UPDATE SET revision=gen_random_uuid(),intentos=0,
   reintentos_transitorios=0,siguiente_en=now(),cambiado_en=now();
  UPDATE public.embeddings_lugar SET fuente_hash=NULL WHERE lugar_id=p_id;
 ELSE
  DELETE FROM public.cola_embeddings WHERE lugar_id=p_id;
  DELETE FROM public.embeddings_lugar WHERE lugar_id=p_id;
 END IF;
 UPDATE public.trabajos_embeddings SET estado='error',error_codigo='source_changed',terminado_en=now()
 WHERE lugar_id=p_id AND estado IN ('pendiente','procesando');
END; $$;

-- Marca el trabajo como fallido y devuelve el intento consumido mientras quede
-- cupo de reintentos transitorios (3). Después, el fallo consume intento normal.
CREATE OR REPLACE FUNCTION public.reprogramar_trabajo_embedding(p_job uuid)
RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  target uuid;
BEGIN
  SELECT t.lugar_id INTO target
  FROM public.trabajos_embeddings t
  WHERE t.id = p_job;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Mismo orden que invalidar_embedding y finalizar_embedding_sync: primero la
  -- cola y después el trabajo. Así una edición del catálogo no queda en deadlock.
  PERFORM 1 FROM public.cola_embeddings c WHERE c.lugar_id = target FOR UPDATE;

  -- Exige la concesión vigente como finalizar_embedding_sync: un worker cuyo
  -- lease venció no puede devolver intentos ni mover el próximo despacho; el
  -- barrido del despachador cierra ese trabajo como 'expired'. Se compara con
  -- clock_timestamp() y no con now(): now() congela el inicio de la transacción,
  -- así que una llamada que espera el lock de la cola después de vencer el lease
  -- seguiría pasando el filtro y devolvería intentos ya consumidos.
  UPDATE public.trabajos_embeddings t
  SET estado = 'error', error_codigo = 'transient', terminado_en = now()
  WHERE t.id = p_job AND t.estado = 'procesando' AND t.vence_en > clock_timestamp()
  RETURNING t.lugar_id INTO target;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.cola_embeddings
  SET reintentos_transitorios = reintentos_transitorios + 1,
      intentos = CASE WHEN reintentos_transitorios < 3
        THEN GREATEST(0, intentos - 1) ELSE intentos END,
      siguiente_en = GREATEST(
        siguiente_en,
        now() + make_interval(mins => power(2, LEAST(reintentos_transitorios, 4))::integer))
  WHERE lugar_id = target;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.reprogramar_trabajo_embedding(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reprogramar_trabajo_embedding(uuid) TO service_role;

COMMENT ON FUNCTION public.reprogramar_trabajo_embedding(uuid) IS
  'Cierra el trabajo fallido y reprograma la cola sin consumir intento mientras queden reintentos transitorios.';

COMMIT;
