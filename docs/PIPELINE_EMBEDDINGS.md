# Pipeline de embeddings — QuéPlan!

Actividad #9: https://trello.com/c/i61cGVKB. Modelo integrado de Supabase `gte-small`, 384 dimensiones, media de tokens y normalización L2. No requiere clave de proveedor externa. La calidad semántica en español se debe evaluar antes de elegir el modelo definitivo del recomendador; la inferencia ONNX integrada emitió aviso de posible deprecación. No mezclar vectores de modelos distintos.

## Despliegue y seguridad

Migración remota aplicada: `20261130001912_pipeline_embeddings_seguro.sql`. Función desplegada `generar-embedding-lugar`, versión 4 en la validación del 29 de noviembre; la versión vigente es v5 y se documenta en `SINCRONIZACION_EMBEDDINGS.md`. La función usa SUPABASE_SERVICE_ROLE_KEY y SUPABASE_URL exclusivamente del entorno del servidor. El gateway no verifica JWT porque cada trabajo utiliza un token aleatorio de 256 bits, temporal y de un solo uso. La BD almacena solo su SHA-256; el reclamo es atómico y exige estado pendiente y no vencido. No acepta texto ni ID enviados por el cliente. Las RPC internas y tablas de trabajos y vectores no son accesibles por anon/authenticated; RLS permanece habilitada. No publicar tokens, encabezados de pg_net ni claves. Solo el administrador puede crear trabajos. No usar desde Ionic.

## Operación manual

Ejecutar `supabase/scripts/encolar_embeddings.sql` en SQL Editor administrativo (revisar URL y evitar lotes simultáneos). El lote está limitado a seis lugares y usa pg_net. Para catálogos mayores se debe seleccionar un conjunto distinto de IDs por lote; la automatización y paginación quedan para la actividad de sincronización. Consultar resultados con `supabase/scripts/verificar_embeddings.sql`. Los estados permiten reintentar errores y recuperar trabajos vencidos. Un vector por UUID (upsert); si hash/modelo coinciden se omite. El hash usa versión, modelo y texto normalizado (nombre, descripción, dirección, público, categorías y etiquetas). Cuando se edite un lugar, los triggers invalidan el hash y lo encolan automáticamente; precios y ubicación exacta se usan como filtros estructurados en la búsqueda híbrida. El worker comprueba de nuevo la fuente antes de persistir y `finalizar_embedding_sync` valida revisión, estado, caducidad y dimensión; la sincronización automática se documenta en `SINCRONIZACION_EMBEDDINGS.md`.

## Evidencia 29 de noviembre de 2026 (Cancún)

Seis vectores distintos de 384 dimensiones, norma aproximadamente 1 y hash presente. Primer lote registró seis HTTP 500 pese a almacenar vectores; se conservó la bitácora de error. Se corrigió la interpretación de respuestas REST sin cuerpo. Segundo lote: seis HTTP 200 omitidos; regeneración controlada de un lugar (invalidación temporal del hash) HTTP 200 completado, seis hashes restaurados. Permisos anon/authenticated de lectura y ejecución interna denegados. Asesor de seguridad: dos avisos informativos RLS sin políticas, intencional para tablas privadas. No se cambió la UI ni el recomendador. CI web y compilación pendientes del PR.

## Limitaciones

Esta sección describe el alcance del 29 de noviembre. La sincronización automática se implementó después en `20261130030101_sincronizacion_embeddings.sql` y se documenta en `SINCRONIZACION_EMBEDDINGS.md`; el ranking híbrido se documenta en `BUSQUEDA_HIBRIDA.md`. La función se desplegó para probar datos reales antes de la revisión; el código se versiona en rama independiente. Revisar historial de migraciones antes de db push. El modelo integrado puede dejar de estar disponible; migrar y regenerar todos los vectores si se cambia de modelo.
