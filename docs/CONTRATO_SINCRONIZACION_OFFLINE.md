# Contrato de sincronización offline — Fase 3

Tarjeta P0: https://trello.com/c/ENcxJjUH. Responsable backend: Francisco. Consumidores: Anwar (persistencia/red), Abad (integración Ionic). QA: Bryan.

## 1. Decisión y alcance

La operación offline del MVP es **solicitar un plan**. Guardar localmente una solicitud estructurada y reenviarla al recuperar red a la Edge Function existente. El POST calcula recomendaciones; no crea lugares, perfiles, favoritos ni historial de usuarios. No requiere login, nuevas tablas, ni un endpoint de escritura administrativa. No almacenar datos personales, claves, GPS preciso ni texto libre en la cola persistente. El servidor devuelve recomendaciones actuales, no una copia del catálogo previo. El contador de cuota del backend sí puede incrementarse por cada petición válida; no es un historial de usuarios.

Esta es sincronización de una solicitud y su resultado, no replicación de una tabla ni garantía de exactamente una ejecución remota. Si el docente exige un registro durable en el servidor, esta variante no lo acredita: acordar primero el requisito y diseñar un registro anónimo con idempotencia y TTL, sin ampliar el CRUD público.

## 2. Contrato HTTP existente

- POST `/functions/v1/buscar-lugares-hibrido`, HTTPS, cabeceras `apikey: <publishable key>` y `Content-Type: application/json`.
- Cliente: `src/app/services/hybrid-search.service.ts` (searchHybrid). Variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; nunca service_role en la app.
- Cuerpo de hasta 4096 bytes. Construir por allowlist (no propagar todo el objeto de cola).
- Para el flujo de la cola offline, enviar `limit: 3` y `rankingVersion: 2` (el servicio existente los añade si se invoca searchHybrid(filters, 3, signal)). La pantalla Plan en línea consulta con `limit: 50` para poder reordenar localmente por cercanía sin repetir la consulta; la cola conserva `limit: 3`.
- Campos estructurados: audience (residente/turista; visitante en la UI se traduce a turista), company (pareja/amigos/solo/familia), intention (comer-conversar/relajarse/crear-aprender/explorar), category opcional (cafeterias/restaurantes/playas/experiencias-creativas/naturaleza-aventura), minBudget/maxBudget opcionales, enteros de 0 a 2147483647 MXN por persona, mínimo <= máximo. Omitir campos sin valor; conservar 0.
- El endpoint admite query opcional de hasta 300 caracteres, pero no persistir texto libre para reenvío offline. Si se necesita una búsqueda textual, solicitarla nuevamente al usuario en línea.
- No enviar requestId, timestamps, estado, GPS, embedding, zona ni otros campos: el servidor rechaza claves fuera de su allowlist. Zona no está implementada como filtro duro del backend actual; no prometer que se respeta. No ampliar silenciosamente filtros en reenvío; si se solicita una zona aún no soportada, mostrarlo como limitación o resolverla antes de habilitar esa opción.

Ejemplo de solicitud guardable:

```json
{
  "audience": "residente",
  "company": "pareja",
  "intention": "comer-conversar",
  "minBudget": 150,
  "maxBudget": 400,
  "limit": 3,
  "rankingVersion": 2
}
```

Respuesta HTTP 200 para la cola offline (`limit: 3`): `modo` (hibrido/catalogo/vacio), `motivo_fallback` (string o null), `version_ranking: 2`, `resultados` (0–3 IDs únicos y datos de CatalogPlace, similitud, score, razones). La pantalla Plan en línea solicita `limit: 50`, recibe hasta 50 resultados y muestra 3 tras reordenar localmente; ese límite mayor no se persiste en la cola. Ver [BUSQUEDA_HIBRIDA.md](BUSQUEDA_HIBRIDA.md). Un 200 vacío o fallback válido también finaliza la solicitud; no reintentar para forzar resultados. No presentar fallback como IA vectorial ni inventar candidatos. Las razones deben provenir de la respuesta.

## 3. Contrato local v1

Preferences guarda un documento con `version: 1`, `requests` y `results`. Cada entrada de `requests` contiene:

```ts
type PendingPlanV1 = {
  requestId: string; // UUID local, nunca se transmite
  sequence: number; // orden local para resolver carreras entre pestañas
  filters: {
    audience: 'residente' | 'turista';
    company: 'pareja' | 'amigos' | 'solo' | 'familia';
    intention: 'comer-conversar' | 'relajarse' | 'crear-aprender' | 'explorar';
    category?: 'cafeterias' | 'restaurantes' | 'playas' |
      'experiencias-creativas' | 'naturaleza-aventura';
    minBudget?: number;
    maxBudget?: number;
  };
  createdAt: number; // epoch ms
  attempts: number;
  nextAttemptAt: number;
  status: 'pending' | 'sending' | 'failed';
  attemptId?: string; // identifica el intento en curso
  leaseExpiresAt?: number; // vencimiento del intento (90 s)
  error?: string;
};
```

El documento guarda además `nextSequence`, `results` (hasta 10 resultados por 24 h) y `dismissed` (IDs descartados para no resucitar un resultado antiguo). Actualización de diciembre de 2026: la coordinación entre pestañas se hace con Web Locks o, como respaldo, un lease de 30 s en IndexedDB; cada envío tiene `attemptId` y `leaseExpiresAt`, y el resultado se guarda en disco antes de despachar el siguiente. El lease de IndexedDB es *best-effort*: `assertOwner` comprueba la propiedad antes de escribir, pero queda una ventana TOCTOU mínima entre esa comprobación y el guardado en Preferences que la API no permite cerrar atómicamente.

- Guardar primero y esperar confirmación de Preferences antes de indicar que se registró la petición. La caché de catálogo/fichas es independiente y se identifica como datos previos; no implica disponibilidad de las imágenes sin red.
- Validar nuevamente los valores y la versión al leer; descartar registros corruptos o vencidos con aviso. TTL 24 h, máximo 10 solicitudes en `requests` y 5 intentos automáticos por solicitud. Con la cola llena se rechaza la nueva sin expulsar fallidas automáticamente: hace falta un descarte explícito o esperar el TTL. `attemptId` conserva la identidad del intento para que otra pestaña pueda guardar su resultado final. No guardar respuestas indefinidamente.
- Deduplicar la misma solicitud pendiente por campos normalizados en orden fijo (no por orden de propiedades JSON), conservando su requestId; distintas solicitudes conservan IDs distintos. Permitir una nueva búsqueda explícita una vez terminada la anterior.
- Un único procesador por pestaña, con exclusión mutua entre pestañas para las transiciones de estado (lectura, `take`, guardado del resultado), arranque, evento de reconexión y botón de reintento. El bloqueo se libera antes de `deliver()`, así que el orden de envío solo está garantizado dentro de cada pestaña: dos pestañas pueden enviar solicitudes pendientes distintas a la vez y completarlas en orden distinto. No lanzar una petición en cada evento si ya hay una en curso. Persistir estado e intentos; al reiniciar, recuperar un sending interrumpido como pending sin olvidar intentos, salvo que otra pestaña conserve un lease vigente.
- En reconexión, comprobar conexión y vencimiento, llamar al servicio real con AbortSignal y timeout (p. ej. 60 s), aceptar solo respuesta válida V2 y asociarla al requestId local. Persistir/remover la entrada al completar; actualizar UI solo si corresponde al contexto visible. Los resultados pueden cambiar entre intentos porque el catálogo es actual.
- No se garantiza ejecución remota exactamente una vez si se pierde la respuesta después de que el servidor procesa el POST. Repetir no duplica registros de negocio porque no hay escrituras de ese tipo; puede consumir cuota otra vez. No fingir idempotencia HTTP ni enviar cabeceras/IDs que el backend no soporta.

| Resultado | Acción |
| --- | --- |
| 200 válido (incluye vacío/fallback) | completar y retirar de cola; mostrar respuesta real |
| Sin red, timeout, 408, 5xx | volver a pending; backoff con jitter; respetar Retry-After si existe; máximo cinco intentos |
| 429 cuota | conservar pending sin consumir intento; respetar Retry-After (mínimo 60 s) hasta recuperación o caducidad original de 24 h |
| 400, 413, 401/403, 404/405 u otro 4xx | failed, detener reenvío automático; mostrar error corregible/configuración |
| 200 con contrato inesperado | failed; no mostrar datos ni reintentar automáticamente |

Backoff sugerido: 5 s, 15 s, 60 s, 120 s entre intentos, con pequeña variación aleatoria; tras el quinto fallo, detener automatismo. Nunca reintentar en bucle con red inestable. La cuota actual es por grupo de red (6/minuto y 60/día UTC) y global (30/minuto y 500/día UTC). La nueva RPC informa el tiempo hasta la ventana disponible más tardía de las cuotas agotadas; el contrato HTTP conserva 429 y Retry-After. Las negativas de cuota no consumen los cinco intentos de transporte; la fecha de reintento se persiste y la solicitud conserva su TTL original de 24 h.

**Punto de integración:** el servicio exporta `HybridSearchError` con `kind`, `status` (null sin HTTP), `retryable` y `retryAfterMs` (null si el encabezado no está disponible). Anwar/Abad deben usar estos campos, no comparar mensajes de UI. El servicio no reintenta por sí solo: el procesador de cola controla timeout, backoff y máximo de intentos. Un abort explícito no se reintenta automáticamente; un timeout sí. Si CORS no expone Retry-After o la API no lo devuelve, utilizar el backoff local, mínimo 60 s para 429. Una respuesta 200 de versión incorrecta, IDs duplicados o modos/puntuaciones inconsistentes se rechaza como error de contrato. Este documento no implementa el almacenamiento ni los handlers de Ionic; son las tareas separadas https://trello.com/c/9jOsY87a y https://trello.com/c/Tvk1H0NA.

## 4. Evidencia real del backend — 30/11/2026, Cancún

Consultas de solo lectura en el proyecto QuéPlan!, sin crear registros ni cambiar políticas:
- 30 activos; 30 IDs distintos y 30 nombres distintos normalizados; 30 georreferenciados.
- 30 portadas con objeto correspondiente en bucket imágenes-lugares (ID real: imagenes-lugares); bucket público. Existencia en Storage, no comprobación visual ni descarga HTTP.
- 30 embeddings de modelo gte-small, dimensión 384 y fuente_hash presente; 0 pendientes en cola; 5 categorías.
- RPC de catálogo ejecutada con rol anon: 30 filas. Contexto residente/pareja/comer-conversar/150–400: 11 candidatos, ninguno excede presupuesto.
- RPC híbrida ejecutada con un embedding existente de un candidato: modo hibrido, 3 resultados únicos, los 3 con similitud y precio máximo entre 150 y 400. No equivale a generar embedding de una consulta textual por HTTP.
- RLS habilitada en lugares, categorias, etiquetas, lugar_categoria, lugar_etiqueta, imagenes_lugar, embeddings_lugar, cola_embeddings, perfiles y favoritos. anon/authenticated sin INSERT/UPDATE/DELETE en catálogo ni lectura/escritura de vectores y cola. authenticated tiene permisos limitados sobre perfiles/favoritos con políticas propias; no se usan en el flujo offline. No se probó aislamiento entre dos usuarios.
- buscar_lugares_v2 ejecutable por anon/authenticated; buscar_lugares_hibrido y reservar_busqueda_hibrida solo por service_role entre los roles inspeccionados.
- Edge Functions buscar-lugares-hibrido (v2) y generar-embedding-lugar (v5) ACTIVE; verify_jwt=false según metadatos de despliegue.
- Prueba HTTP desde el entorno de trabajo bloqueada por resolución DNS. No se declara comprobación HTTP exitosa, ni reenvío nativo ejecutado. La CI contiene smoke HTTP real; revisar resultado del PR, ejecutar Postman y QA Android antes de cerrar.

### Consultas reproducibles

Ejecutar individualmente desde SQL Editor con permisos administrativos; para las pruebas anon usar transacción y rollback. No modifican datos.

```sql
WITH c AS (SELECT * FROM public.buscar_lugares_v2(p_limite=>50))
SELECT count(*) AS catalogo,
 count(DISTINCT id) AS ids_unicos,
 count(DISTINCT lower(trim(nombre))) AS nombres_unicos,
 count(*) FILTER (WHERE latitud IS NOT NULL AND longitud IS NOT NULL) AS georreferenciados,
 count(*) FILTER (WHERE portada_ruta IS NOT NULL AND EXISTS (
   SELECT 1 FROM storage.objects o
   WHERE o.bucket_id='imagenes-lugares' AND o.name=c.portada_ruta
 )) AS portadas_en_storage,
 count(*) FILTER (WHERE EXISTS (
   SELECT 1 FROM public.embeddings_lugar e WHERE e.lugar_id=c.id
    AND e.modelo='gte-small' AND extensions.vector_dims(e.embedding)=384
    AND e.fuente_hash IS NOT NULL
 )) AS embeddings_validos,
 (SELECT count(*) FROM public.lugares WHERE activo) AS activos,
 (SELECT count(*) FROM public.cola_embeddings) AS pendientes,
 (SELECT count(*) FROM public.categorias) AS categorias
FROM c;
```

```sql
BEGIN READ ONLY;
SET LOCAL ROLE anon;
SELECT count(*) AS catalogo_anon FROM public.buscar_lugares_v2(p_limite=>50);
SELECT count(*) AS candidatos,
 count(*) FILTER (WHERE precio_max_mxn>400 OR precio_max_mxn IS NULL) AS fuera_presupuesto
FROM public.buscar_lugares_v2(p_compania_slug=>'pareja',
 p_intencion_slug=>'comer-conversar',p_publico_objetivo=>'residente',
 p_presupuesto_min=>150,p_presupuesto_max=>400,p_limite=>50);
ROLLBACK;
```

```sql
WITH v AS (
 SELECT e.embedding FROM public.embeddings_lugar e
 JOIN public.buscar_lugares_v2(p_compania_slug=>'pareja',
  p_intencion_slug=>'comer-conversar',p_publico_objetivo=>'residente',
  p_presupuesto_min=>150,p_presupuesto_max=>400,p_limite=>50) c ON c.id=e.lugar_id
 ORDER BY c.nombre LIMIT 1
), r AS (
 SELECT public.buscar_lugares_hibrido(embedding,NULL,'pareja',
 'comer-conversar','residente',150,400,3) AS data FROM v
)
SELECT data->>'modo' AS modo, jsonb_array_length(data->'resultados') AS resultados,
 (SELECT count(DISTINCT x->>'id') FROM jsonb_array_elements(data->'resultados') x) AS unicos,
 (SELECT count(*) FROM jsonb_array_elements(data->'resultados') x
  WHERE (x->>'precio_max_mxn')::int BETWEEN 150 AND 400
    AND (x->>'similitud') IS NOT NULL) AS validos
FROM r;
```

```sql
SELECT r.rol,t.relname AS tabla,t.relrowsecurity AS rls,
 has_table_privilege(r.rol,t.oid,'INSERT') AS ins,
 has_table_privilege(r.rol,t.oid,'UPDATE') AS upd,
 has_table_privilege(r.rol,t.oid,'DELETE') AS del,
 has_table_privilege(r.rol,t.oid,'SELECT') AS sel
FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace
CROSS JOIN (VALUES('anon'),('authenticated')) r(rol)
WHERE n.nspname='public' AND t.relname IN
 ('lugares','imagenes_lugar','embeddings_lugar','cola_embeddings','categorias',
  'lugar_categoria','etiquetas','lugar_etiqueta','perfiles','favoritos')
ORDER BY r.rol,t.relname;

SELECT r.rol,p.proname,has_function_privilege(r.rol,p.oid,'EXECUTE') AS ejecutable
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
CROSS JOIN (VALUES('anon'),('authenticated'),('service_role')) r(rol)
WHERE n.nspname='public' AND p.proname IN
 ('buscar_lugares_v2','buscar_lugares_hibrido','reservar_busqueda_hibrida')
ORDER BY r.rol,p.proname;
```

## 5. QA y aceptación

Configurar variables públicas de entorno y ejecutar `node scripts/hybrid-smoke.mjs` (consume cuota real). No usar service_role en Postman público. Confirmar 200 V2, filtros, 400 por rango invertido/campos inválidos, vacío/fallback. Registrar resultado, no asumirlo.

Prueba de Anwar/Abad/Bryan en Android:
1. En línea, consultar catálogo y ficha; desactivar red y reabrir: datos previos con aviso, sin GPS obligatorio.
2. Elegir contexto del ejemplo, guardar solicitud sin red, repetir pulsación: una entrada pendiente. Cerrar/reabrir app: conservar solicitud sin secretos.
3. Recuperar conexión: un procesador envía payload permitido, captura HTTP 200, muestra hasta tres resultados reales y retira entrada. Repetir evento de red: no vuelve a enviar una entrada completada.
4. Simular timeout/429 y reconexiones repetidas con transporte controlado: no duplicar trabajo local; verificar backoff y máximo de intentos. Simular 400/413: detener automático.
5. Primera apertura offline sin caché: aviso explícito, no datos simulados. Denegar GPS y confirmar que la solicitud estructurada aún funciona.
6. Verificar que no se persisten texto libre, GPS, claves ni identificadores de cuenta y que los datos caducan.

## 6. Decisión aceptada y seguimiento

Se acepta la estrategia de solicitud local y reenvío al recomendador existente, sin registro durable de negocio en Supabase. No se requiere nueva tabla para esta actividad. Esta decisión del proyecto no constituye confirmación del docente.

El PR #53 fue integrado en main. GitHub Actions completó [catálogo web, typecheck, build, ranking y smoke HTTP real](https://github.com/ANDY-TONDERSON/quePlan/actions/runs/46551922208) y [compilación Android debug](https://github.com/ANDY-TONDERSON/quePlan/actions/runs/46551923688) con éxito. La limitación DNS del entorno original queda superada mediante CI. No se encontró una aprobación independiente registrada en el PR #53. La prueba Android de desconexión/reconexión sigue correspondiendo a Anwar/Abad/Bryan.

Esta revisión incorpora transporte con errores tipados y smoke sin red (`node scripts/hybrid-transport-smoke.mjs`), ejecutado también al inicio de `scripts/hybrid-smoke.mjs`. El nuevo PR debe tener revisión y checks verdes; no equivale a la implementación de la cola ni del filtro por zona.


## 7. Implementación en la rama de sincronización

En **¿Qué plan? → Solicitar plan**, la app guarda los filtros estructurados en Preferences y usa Network para activar el envío al iniciar la sesión y al reconectar. El botón usa las preferencias de Perfil. Al completar, el procesador guarda el resultado y retira la solicitud en una sola escritura local. Conserva hasta diez resultados de contextos distintos por 24 horas. Una solicitud fallida se puede descartar y volver a crear. Un cierre tras el POST y antes de guardar el resultado puede consumir cuota de nuevo.

Inicio conserva hasta diez consultas por categoría y presupuesto. Las fichas se guardan por UUID al abrirlas, hasta cincuenta. Tras un error de conexión se indica la fecha de la copia disponible. Las fotos y las teselas de OpenStreetMap requieren conectividad si el navegador no las tiene. El procesador funciona mientras la app está en ejecución y recupera las solicitudes al abrirla de nuevo.

Para repetir la verificación de la cola ejecuta `node --test scripts/offline-plan-smoke.mjs`. Con Preview configurado y Playwright instalado, ejecuta `node scripts/offline-plan-ui-smoke.mjs` y `node --test scripts/home-smoke.mjs`. Los escenarios simulan desconexión y respuestas HTTP. Plan en línea también reordena por cercanía en el dispositivo sin volver a consultar la búsqueda híbrida; descartar una solicitud fallida mantiene visible el último resultado válido del mismo contexto. La instalación y las pruebas físicas Android continúan a cargo de QA.
