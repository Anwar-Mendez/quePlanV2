-- QA en un entorno de prueba, como administrador y con psql -v ON_ERROR_STOP=1.
-- La transacción revierte el lugar y los trabajos creados para la prueba.
BEGIN;

SET LOCAL ROLE authenticated;

DO $check$
BEGIN
  IF NOT pg_catalog.row_security_active('public.perfiles'::regclass)
    OR NOT pg_catalog.row_security_active('public.favoritos'::regclass)
    OR NOT pg_catalog.row_security_active('public.embeddings_lugar'::regclass) THEN
    RAISE EXCEPTION 'RLS no está activa para authenticated en perfiles, favoritos o embeddings_lugar';
  END IF;
END $check$;

RESET ROLE;

DO $check$
DECLARE
  client_role text;
  table_name text;
  place_id uuid := gen_random_uuid();
  legacy_hash text := encode(extensions.gen_random_bytes(32), 'hex');
  sync_hash text := encode(extensions.gen_random_bytes(32), 'hex');
  sync_revision uuid;
  job_id uuid;
BEGIN
  FOREACH client_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF pg_catalog.has_function_privilege(client_role, 'public.reclamar_trabajo_embedding(text)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.reclamar_trabajo_embedding_v2(text)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.buscar_lugares_hibrido(extensions.vector,text,text,text,text,integer,integer,integer)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.reservar_busqueda_hibrida()', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.reservar_busqueda_hibrida_cliente(text)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.reservar_busqueda_hibrida_con_reintento(text)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.reservar_busqueda_hibrida_ventana()', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.reservar_busqueda_hibrida_cliente_ventana(text)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.reservar_busqueda_hibrida_detallada(text)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.liberar_busqueda_hibrida_cliente(text,timestamptz,date,timestamptz,date,boolean)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.despachar_embeddings(text)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.invalidar_embedding(uuid)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.finalizar_embedding_sync(uuid,uuid,uuid,text,extensions.vector)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.reprogramar_trabajo_embedding(uuid)', 'EXECUTE')
      OR pg_catalog.has_function_privilege(client_role, 'public.fuente_embedding_lugar(uuid)', 'EXECUTE') THEN
      RAISE EXCEPTION 'El rol % tiene acceso a una función interna del backend', client_role;
    END IF;
    FOREACH table_name IN ARRAY ARRAY['trabajos_embeddings', 'cola_embeddings', 'cuota_busqueda_hibrida', 'cuota_busqueda_cliente', 'embeddings_lugar'] LOOP
      -- has_any_column_privilege también cubre los GRANT por columna, que
      -- has_table_privilege no detecta; DELETE se comprueba a nivel de tabla.
      IF pg_catalog.has_any_column_privilege(client_role, 'public.' || table_name, 'SELECT')
        OR pg_catalog.has_any_column_privilege(client_role, 'public.' || table_name, 'INSERT')
        OR pg_catalog.has_any_column_privilege(client_role, 'public.' || table_name, 'UPDATE')
        OR pg_catalog.has_table_privilege(client_role, 'public.' || table_name, 'DELETE') THEN
        RAISE EXCEPTION 'El rol % tiene acceso a la tabla privada %', client_role, table_name;
      END IF;
    END LOOP;
  END LOOP;

  INSERT INTO public.lugares (id, nombre, descripcion, activo)
  VALUES (place_id, 'QA endurecimiento', 'Prueba transaccional de la cola', true);
  SELECT revision INTO STRICT sync_revision
  FROM public.cola_embeddings WHERE lugar_id = place_id;

  SET LOCAL ROLE service_role;

  INSERT INTO public.trabajos_embeddings (lugar_id, token_hash)
  VALUES (place_id, legacy_hash)
  RETURNING id INTO job_id;

  IF EXISTS (SELECT FROM public.reclamar_trabajo_embedding_v2(legacy_hash)) THEN
    RAISE EXCEPTION 'La función v2 reclamó un trabajo legacy';
  END IF;
  IF NOT EXISTS (
    SELECT FROM public.reclamar_trabajo_embedding(legacy_hash) AS claim
    WHERE claim.id = job_id AND claim.lugar_id = place_id
  ) THEN
    RAISE EXCEPTION 'La función legacy no reclamó su trabajo';
  END IF;
  IF EXISTS (SELECT FROM public.reclamar_trabajo_embedding(legacy_hash)) THEN
    RAISE EXCEPTION 'La función legacy volvió a reclamar el mismo trabajo';
  END IF;

  UPDATE public.trabajos_embeddings SET estado = 'completado', terminado_en = now()
  WHERE id = job_id;

  INSERT INTO public.trabajos_embeddings (lugar_id, token_hash, revision_sync)
  VALUES (place_id, sync_hash, sync_revision)
  RETURNING id INTO job_id;

  IF EXISTS (SELECT FROM public.reclamar_trabajo_embedding(sync_hash)) THEN
    RAISE EXCEPTION 'La función legacy reclamó un trabajo con revision_sync';
  END IF;
  IF NOT EXISTS (
    SELECT FROM public.reclamar_trabajo_embedding_v2(sync_hash) AS claim
    WHERE claim.id = job_id AND claim.lugar_id = place_id AND claim.revision_sync = sync_revision
  ) THEN
    RAISE EXCEPTION 'La función v2 no devolvió el trabajo con su revisión';
  END IF;
  IF EXISTS (SELECT FROM public.reclamar_trabajo_embedding_v2(sync_hash)) THEN
    RAISE EXCEPTION 'La función v2 volvió a reclamar el mismo trabajo';
  END IF;
END $check$;

ROLLBACK;
SELECT 'QA de endurecimiento OK' AS resultado;
