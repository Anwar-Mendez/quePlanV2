# Pipeline de embeddings — QuéPlan!

Actividad #9: https://trello.com/c/i61cGVKB. Modelo integrado de Supabase `gte-small`, 384 dimensiones, media de tokens y normalización L2. No requiere clave de proveedor externa. La calidad semántica en español se debe evaluar antes de elegir el modelo definitivo del recomendador; la inferencia ONNX integrada emitió aviso de posible deprecación. No mezclar vectores de modelos distintos.

## Despliegue y seguridad

Migración remota aplicada: `20261130001912_pipeline_embeddings_seguro.sql`. Función desplegada `generar-embedding-lugar`, versión 4 en la validación del 29 de noviembre; la versión vigente es v5 y se documenta en `SINCRONIZACION_EMBEDDINGS.md`. La función usa SUPABASE_SERVICE_ROLE_KEY y SUPABASE_URL exclusivamente del entorno del servidor. El gateway no verifica JWT porque cada trabajo utiliza un token aleatorio de 256 bits, temporal y de un solo uso. La BD almacena solo su SHA-256; el reclamo es atómico y exige estado pendiente y no vencido. No acepta texto ni ID enviados por el cliente. Las RPC internas y tablas de trabajos y vectores no son accesibles por anon/authenticated; RLS permanece habilitada. No publicar tokens, encabezados de pg_net ni claves. Solo el administrador puede crear trabajos. No usar desde Ionic.

## Operación manual

Ejecutar `supabase/scripts/encolar_embeddings.sql` en SQL Editor administrativo para adelantar el despacho de hasta seis trabajos de la cola. Confirmar que la URL corresponde al entorno antes de ejecutarlo. Los cambios en la fuente invalidan el hash y encolan una nueva revisión automáticamente. Para forzar la regeneración de un lugar, llamar a `public.invalidar_embedding` con su UUID. Consultar cobertura, estados y reintentos con `supabase/scripts/verificar_sincronizacion_embeddings.sql`.

El hash incluye la versión, el modelo y el texto normalizado del lugar, con sus categorías y etiquetas. El worker vuelve a leer la fuente antes de persistir y `finalizar_embedding_sync` valida revisión, estado, caducidad y dimensión antes de publicar el vector y confirmar el trabajo en la misma transacción. `20261219121000_reintentar_trabajos_transitorios.sql` separa los fallos transitorios (inferencia caída, 408/429/5xx de PostgREST) de los definitivos: los primeros se reprograman con backoff y no consumen los cinco intentos, hasta tres
reprogramaciones por revisión. `reprogramar_trabajo_embedding` exige además que la
concesión del trabajo siga vigente (`vence_en > now()`), igual que
`finalizar_embedding_sync`: un worker con el lease vencido no devuelve intentos ni
mueve la próxima ejecución. Hay dos desenlaces según quién actúe primero: si el
worker reporta el fallo antes del barrido, su cierre de respaldo deja el trabajo en
`estado='error'` con el código de error original y el barrido no lo altera (solo
toca trabajos `pendiente` o `procesando`); si el barrido llega primero, marca como
`expired` los trabajos elegibles `pendiente` o `procesando` con `vence_en` pasado.
En ambos casos la cola conserva los intentos consumidos y la próxima ejecución no
se adelanta por ese fallo.

## Evidencia 29 de noviembre de 2026 (Cancún)

Seis vectores distintos de 384 dimensiones, norma aproximadamente 1 y hash presente. Primer lote registró seis HTTP 500 pese a almacenar vectores; se conservó la bitácora de error. Se corrigió la interpretación de respuestas REST sin cuerpo. Segundo lote: seis HTTP 200 omitidos; regeneración controlada de un lugar (invalidación temporal del hash) HTTP 200 completado, seis hashes restaurados. Permisos anon/authenticated de lectura y ejecución interna denegados. Asesor de seguridad: dos avisos informativos RLS sin políticas, intencional para tablas privadas. No se cambió la UI ni el recomendador. CI web y compilación pendientes del PR.

## Limitaciones

Esta sección describe el alcance del 29 de noviembre. La sincronización automática se implementó después en `20261130030101_sincronizacion_embeddings.sql` y se documenta en `SINCRONIZACION_EMBEDDINGS.md`; el ranking híbrido se documenta en `BUSQUEDA_HIBRIDA.md`. La función se desplegó para probar datos reales antes de la revisión; el código se versiona en rama independiente. Revisar historial de migraciones antes de db push. El modelo integrado puede dejar de estar disponible; migrar y regenerar todos los vectores si se cambia de modelo.
