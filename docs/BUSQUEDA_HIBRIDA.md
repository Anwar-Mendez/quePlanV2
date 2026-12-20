# Búsqueda vectorial híbrida — QuéPlan!

Actividad #17: https://trello.com/c/mF2L5WTO. Migración remota aplicada 20261130023845. Función Edge buscar-lugares-hibrido v1; el ranking V2 opt-in se documenta al final.

## Contrato
POST /functions/v1/buscar-lugares-hibrido con publishable key (sin secretos). Campos opcionales: audience, company, intention, category, minBudget, maxBudget, query (máximo 300 caracteres), limit (1–50, servidor 10; servicio QA 3). Slugs del catálogo V2. No enviar datos personales, GPS ni vectores. Solo/familia/explorar son valores reconocidos pero todavía no tienen etiquetas en el seed; pueden devolver vacío. El presupuesto es MXN estimado por persona.

El servidor construye el contexto con perfil, compañía, intención, categoría y texto, genera un embedding gte-small 384D normalizado y filtra primero usando buscar_lugares_v2 (hasta 50 candidatos). Luego compara con vectores compatibles mediante 1 - distancia coseno. Orden descendente, nulos al final, desempate por mínimo de precio, nombre e ID. No es probabilidad ni porcentaje de satisfacción. Las filas de `embeddings_lugar` sin hash, nulas o con dimensión distinta de 384 se ignoran y no abortan la consulta; el resultado cae al modo catálogo. Este párrafo describe el contrato base; el ranking V2 opt-in añade score y razones y se detalla al final.

Respuesta: modo hibrido (al menos una puntuación real), catalogo (fallback sin puntuaciones), vacio (sin coincidencias), motivo_fallback nullable, resultados (contrato CatalogPlace + similitud nullable). Un resultado sin score nunca debe presentarse como vectorial. Sin contexto, sin embeddings compatibles o error de inferencia, el fallback se indica explícitamente; si falla la inferencia y no hay candidatos, `modo` es `vacio` y `motivo_fallback` vale `inferencia_no_disponible`. HTTP 400 datos inválidos, 413 tamaño, 429 cuota, 503 servicio no disponible.

## Seguridad y límites
RPC y vectores privados, service_role solo en Edge. Endpoint deliberadamente público para MVP sin cuentas, validación estricta de cuerpo (4096 bytes), cuota por cliente atómica de 6/minuto y 60/día más la cuota global de 30/minuto y 500/día UTC. El cliente se identifica con el SHA-256 salado de su grupo de red: se recorre `x-forwarded-for` de derecha a izquierda y se toma la primera dirección pública (`cf-connecting-ip` solo como respaldo; `x-real-ip` se ignora porque es suplantable), con IPv6 agrupada por prefijo /64; la IP no se persiste y `QUOTA_HASH_SALT` es un secreto de la función que debe tener al menos 32 caracteres (la función responde 503 si falta o es más corto). Las IPv4 se validan por octetos y sin ceros a la izquierda. Aún no es un límite por identidad: un tercero con muchas direcciones puede consumir el techo global. CORS no usa comodín: solo autoriza los orígenes conocidos (WebView de Android e iOS y servidores de desarrollo) y `ALLOWED_ORIGINS` los amplía; siempre con `Vary: Origin`. Véase [remediación](auditorias/2026-12-01/REMEDIACION.md). No modifica catálogo ni perfiles. La sincronización de vectores ante ediciones está implementada en `20261130030101_sincronizacion_embeddings.sql` y se documenta en `SINCRONIZACION_EMBEDDINGS.md`; la frescura depende de que el cron y el worker estén activos. La migración `20261130220000_endurecer_dimension_hibrida.sql` ignora vectores legacy con dimensión distinta de 384; debe aplicarse en el entorno antes de desplegar esta revisión. gte-small presenta limitaciones multilingües y aviso de posible deprecación.

`20261210195743_asegurar_reserva_atomica_cuotas.sql` hace atómica la reserva de ambas cuotas. Un
rechazo global evita la escritura en la tabla de clientes y un rechazo por cliente revierte la
reserva global. Las solicitudes atrasadas conservan las ventanas más recientes. Aplica esta
migración antes de desplegar la función que invoca la cuota por cliente.
`20261210211500_informar_reintento_cuota_hibrida.sql` añade una RPC privada que conserva
la reserva atómica y devuelve segundos hasta que se liberen las cuotas agotadas (minuto
o medianoche UTC). El HTTP 429 publica este valor en `Retry-After`; la cola offline
conserva el plan sin gastar un intento, respetando la caducidad de 24 h. La Edge Function
mantiene compatibilidad con las RPC anteriores únicamente ante 404 durante el despliegue: si
falta la reserva detallada pero sigue disponible `reservar_busqueda_hibrida_con_reintento`,
usa esa espera calculada en la base en vez de fijar 60 s.
`20261219120000_compensar_cuota_hibrida.sql` añade una RPC privada que devuelve la reserva
cuando el trabajo falla después de reservar (timeout, 5xx de PostgREST o error no
recuperable). La reserva devuelve las ventanas global y de cliente que realmente cobró, y
la devolución comprueba cada contador por separado: el minuto cobrado debe seguir vigente
para devolver el minuto (el minuto nuevo nunca se descuenta) y el día UTC para devolver el
día. El cargo global se conserva cuando ya se inició trabajo: la inferencia (aunque falle)
o la consulta al RPC del catálogo, que siempre se ejecuta después de reservar aunque no haya
contexto. Solo se devuelve si el fallo ocurre antes de iniciar trabajo, porque la cuota global
acota el trabajo iniciado y no solo las solicitudes admitidas. En todos los casos se devuelven
las ventanas del cliente que sigan vigentes.
Nunca deja un contador en cero; si la devolución falla, el 503 se mantiene.

### Desarrollo por red local

La lista CORS predeterminada admite los WebView nativos y los orígenes de loopback especificados en la función, pero no las IP LAN que imprime Vite. Para probar desde otro dispositivo, el operador autorizado debe agregar el origen exacto (esquema, host y puerto, sin barra final) a `ALLOWED_ORIGINS` en el proyecto de desarrollo/QA, conservando las entradas existentes y retirando la temporal al finalizar. Si no se autoriza, el navegador bloquea el preflight del POST JSON con `apikey` y la cola offline lo interpreta como fallo de transporte, no como HTTP 429. Consulta los [pasos y comprobaciones de LAN](../README.md#pruebas-web-desde-otro-dispositivo-lan). Como alternativa usa loopback en la computadora o una compilación nativa con origen permitido. No reintroducir el comodín.

## QA
En /test se mantiene la búsqueda convencional y se añade botón separado Probar búsqueda híbrida. Plan (¿Qué plan?) consume la Edge Function con `limit: 50` y `rankingVersion: 2` usando las preferencias de Perfil, muestra hasta 3 recomendaciones y, si hay GPS, las reordena en el dispositivo sin repetir la consulta; si responde con error (429 incluido) muestra 3 opciones de `buscar_lugares_v2` con el aviso de que no hay similitud vectorial. Para cuidar la cuota global, Plan no repite la consulta al volver a la pestaña si las preferencias no cambiaron, ni al activar o quitar la ubicación, y difiere la petición para que el doble montaje de StrictMode no la duplique. La cola offline conserva `limit: 3`. Inicio no usa la búsqueda híbrida. Ejecutar node scripts/hybrid-smoke.mjs con VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY configurados. CI lo ejecuta solo por `workflow_dispatch` con secretos porque cada llamada consume cuota real; en cada PR corre `node --test scripts/seguridad-sql-smoke.mjs` como regresión de cuotas y políticas y `node --test scripts/catalog-cache-smoke.mjs` para la caché. No utilizar credenciales privadas.

Evidencia real del 29 de noviembre: residente/pareja/comer-conversar/150–400, texto cafetería tranquila para conversar: Sugart 0.897570, Macchinetta 0.887147, Millos 0.876511. Amigos/crear-aprender: Divino Pinto 0.890818. Máximo 200: Macchinetta; máximo 50: vacío. Sin contexto: catálogo; rango invertido: 400. SQL con vector incompatible de 2 dimensiones: catálogo/sin_embeddings_compatibles. Prueba transaccional de cuota al límite: reserva adicional false y rollback. Permisos de cliente denegados. Los resultados cambian si cambia el catálogo; no son benchmark de calidad semántica.

## Ranking V2 — E4
Tarjeta https://trello.com/c/LhSur5pi. Petición opt-in `rankingVersion: 2`, servicio de la app solicita V2; sin versión conserva V1 y su contrato. El RPC pgvector existente filtra hasta 50 candidatos con filtros duros, luego Edge aplica ranking y límite. Con texto útil, score = 0.85 × (coseno + 1)/2 + 0.15 × proporción de términos distintos presentes en nombre, descripción, categorías y etiquetas. Sin texto útil, score = (coseno + 1)/2. Normaliza acentos, mayúsculas, palabras vacías; coincidencia exacta de tokens, sin stemming. Orden descendente, nulos al final; desempate por orden original del RPC. Los pesos son heurísticos, no calibrados ni probabilidad. No modifica los filtros ni precios. Sin vector no asigna score, mantiene modo/motivo y orden catálogo. Razones verificables según filtros satisfechos, ficha y máximo estimado; no se inventan motivos ni se promete un precio garantizado. Se mantiene cuota, seguridad, validación y modelo existentes. Respuesta añade version_ranking=2, score nullable, coincidencia_textual nullable, razones[]; similitud original permanece. No se introduce umbral arbitrario; etiquetas solo/familia/explorar siguen limitadas. La pantalla /test muestra score y razones; integración de pantalla Plan corresponde a su tarea separada. Pruebas: node scripts/ranking-smoke.mjs y node scripts/hybrid-smoke.mjs (HTTP real); CI y revisión independiente requeridas. Validación preliminar con RPC real y embedding de lugar existente, no equivalente a evaluar inferencia de consultas ni calidad general.
