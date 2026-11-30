# Auditoría del backend — 30 de noviembre de 2026

Rama: `fix/auditoria-backend`. Alcance: solo backend (`supabase/`, scripts SQL/Edge y workflow de catálogo). No se modificó el frontend, el catálogo ni el esquema de producción. La única escritura en producción fue la reserva de cuota de una llamada de prueba al endpoint híbrido; no se insertaron ni modificaron lugares.

## Método

1. Lectura completa de las 6 migraciones existentes, las 2 Edge Functions, `ranking.mjs`, los 16 scripts SQL preexistentes y `supabase/config.toml` (nuevo). Después se añadieron dos migraciones y un script de regresión.
2. Pruebas en un PostgreSQL 16.16 desechable en Docker con PostGIS, pgvector, pg_cron y un stub local de pg_net. El esquema base mínimo se reconstruyó a partir de las columnas y relaciones que referencian las migraciones y scripts; **no** es el esquema de producción.
3. Consultas de solo lectura a producción con la publishable key para confirmar 30 lugares activos, 5 categorías y 6 etiquetas, más una llamada controlada al endpoint híbrido que consume cuota.
4. Pruebas de regresión SQL para los defectos encontrados y ejecución de `probar_sincronizacion_embeddings.sql` y `verificar_endurecimiento.sql`.

## Hallazgos y correcciones

| Prioridad | Hallazgo | Evidencia | Acción |
|---|---|---|---|
| Alta | La función legacy `reclamar_trabajo_embedding` reclamaba también trabajos con `revision_sync`, permitiendo que un worker v4 se saltara la validación de revisión y publicación atómica. | En la BD de prueba, un trabajo v2 insertado manualmente fue reclamado por v1: `reclamados_por_v1 = 1`. | `20261130210000_endurecer_backend.sql` exige `revision_sync IS NULL` en v1. Prueba RED→GREEN: antes 1, después 0. |
| Alta (despliegue) | `verify_jwt = false` solo estaba documentado; no había `supabase/config.toml`. Un entorno nuevo con los valores por defecto rechazaría las llamadas antes de ejecutar las funciones. | El repo no tenía configuración de funciones; la producción sí responde con solo `apikey`, lo que confirma que el ajuste existe fuera del repositorio. | Se agregó `supabase/config.toml` con `verify_jwt = false` para las dos funciones y validación en CI. |
| Media (seguridad) | `perfiles` y `favoritos` tenían RLS deshabilitado en el repositorio y concesiones DML a `authenticated` sin políticas versionadas. | `relrowsecurity = f` para ambas tablas; grants `SELECT/INSERT/UPDATE` y `SELECT/INSERT/DELETE`. La prueba con `SET ROLE authenticated` leía e insertaba filas. | La migración habilita RLS en ambas tablas; sin políticas, el acceso por fila queda denegado por defecto. También habilita RLS en `embeddings_lugar` como defensa en profundidad. `verificar_endurecimiento.sql` comprueba RLS, ausencia de políticas y que `authenticated` no tenga `BYPASSRLS`. Prueba RED→GREEN. |
| Media | El despachador usa `net.http_post`, pero ninguna migración aseguraba `pg_net`. | `20261130030101` crea `pg_cron` y usa `net.http_post`; no crea `pg_net`. Si falta, el cron falla en el primer despacho. | Se separó `20261130205900_extensiones_backend.sql`: crea/verifica pg_net y pgcrypto. Si falla, no revierte RLS ni el arreglo legacy de la migración siguiente. |
| Media | `preparar_catalogo_lote_1.sql` y `lote_2.sql` no detectaban un UUID ya ocupado por otro nombre; `ON CONFLICT (id) DO NOTHING` lo silenciaba. | Con una fila renombrada, el script anterior terminó con `exit=0`; el nuevo aborta con `UUID ocupado por otro lugar`. | Guarda de UUID/nombre en ambos scripts. Prueba RED (exit 0) → GREEN (exit 3). |
| Baja (QA) | El primer QA de endurecimiento podía chocar con el índice único parcial de trabajos activos y solo comprobaba el flag de RLS. | El índice `trabajos_embeddings_un_activo` impide dos trabajos pendientes por lugar; la revisión señaló que un lugar ocupado producía un falso fallo. | El script elige un lugar sin trabajos activos, comprueba políticas ausentes y `BYPASSRLS`, y revierte todo. Probado con un lugar ocupado. |
| Baja (CI) | El workflow no ejecutaba ninguna prueba del backend; solo compilaba el frontend y probaba contra el Supabase compartido. | `catalog-ci.yml` no incluía `ranking-smoke` ni validación de `config.toml`. | Se agregaron ambos pasos. Sigue sin aplicar migraciones ni desplegar/probar Edge Functions; se documenta como límite. |
| Baja (documentación) | `AGENTS.md`, `CATALOGO_SUPABASE.md`, `PIPELINE_EMBEDDINGS.md` y `SINCRONIZACION_EMBEDDINGS.md` describían seis lugares, worker v4 o ausencia de recomendador. | Comparación contra el código y producción (30 activos, V2, híbrido, worker v5). | Documentación actualizada; el detalle histórico se conserva con fecha. |
| Bloqueada | El repositorio no permite reconstruir la base desde cero: faltan las nueve tablas base, políticas RLS y el seed. Las migraciones son incrementales y los 30 lugares viven en scripts operativos. | La primera migración hace `ALTER TABLE public.lugares` y falla en una BD vacía. | No se inventó el esquema. Se documenta la brecha y se pide un `pg_dump --schema-only` autorizado para una migración base revisada. |
| Limitación | Cuota global (30/min, 500/día), 50 candidatos y lugares con `precio_max_mxn` nulo excluidos de filtros de presupuesto. | Código de `reservar_busqueda_hibrida`, `buscar_lugares_hibrido` y datos de producción (4 activos con máximo nulo). | Se documentan; no se cambian porque afectan el contrato y el costo de inferencia. |

## Código muerto y variables

- `public.buscar_lugares` (V1) y `public.reclamar_trabajo_embedding` (v1) se conservan deliberadamente por compatibilidad con clientes/workers publicados. No son código muerto; ahora v1 está acotada a trabajos legacy.
- En la revisión manual no se identificaron variables sin usar en las funciones SQL ni en las Edge Functions. `ranking.mjs` y `probar_sincronizacion_embeddings.sql` usan todas sus variables.
- `supabase/scripts/encolar_embeddings.sql` y `programar_embeddings.sql` siguen llevando la URL del proyecto concreto; es una limitación operativa documentada, no un error de ejecución para este entorno. La programación con `cron.schedule` es idempotente por nombre (probado: dos ejecuciones dejan un solo job).

## Verificación ejecutada

- Las 6 migraciones existentes más las 2 nuevas (`20261130205900` y `20261130210000`) aplicadas en orden sobre el esquema base de prueba; reconstrucción completa desde cero.
- Lotes 1–4: preparar, completar y publicar; resultado **30 activos / 31 registros** en la BD de prueba.
- `probar_sincronizacion_embeddings.sql`: `QA transaccional OK` con rollback.
- Regresión v1: trabajo con `revision_sync` no reclamado (`0` filas) tras la migración.
- Regresión RLS: `authenticated` no lee ni inserta en `perfiles` con RLS habilitado; el script comprueba además que no haya políticas permisivas ni `BYPASSRLS`.
- `supabase/scripts/verificar_endurecimiento.sql`: OK, incluso con un lugar ocupado por un trabajo pendiente; revierte sus inserts.
- `node scripts/ranking-smoke.mjs`: determinismo, acentos, pesos, límites, razones y fallback correctos.
- `npm run typecheck`: OK, sin errores.
- `npm run build`: OK; Vite transformó 301 módulos y emitió la advertencia conocida del chunk principal de 1.60 MB.
- `node scripts/catalog-smoke.mjs`: contrato V2, coordenadas, imágenes, presupuesto estricto, estado vacío, restablecimiento y navegación del pin remoto: OK.
- `node scripts/geolocation-smoke.mjs`: web, android-granted, android-denied, android-timeout y android-disabled: 5/5 OK.
- `node --test scripts/place-detail-smoke.mjs`: 3/3 OK (pines válidos, ficha local/remota, IDs inexistentes y fallo de teselas).
- `node scripts/hybrid-smoke.mjs`: contexto, orden, presupuesto, vacío, fallback y validación: OK.
- Endpoint híbrido real: una llamada controlada con `rankingVersion: 2` devolvió `modo: hibrido`, `score` y `razones`; el smoke híbrido consumió varias unidades de cuota.
- No se probaron las Edge Functions en local con Deno ni se compiló Android/iOS. El `pg_net` local es un stub; la extensión real no se instaló en el contenedor.

## Observaciones no corregidas

- **Filtro de compañía degenerado en los datos:** los lotes 1–4 etiquetan cada lugar con `pareja` y `amigos` a la vez, así que el filtro de compañía no discrimina en 24 de 30 lugares. Corregirlo requiere una revisión editorial lugar por lugar y un script de actualización; no se hizo a ciegas para no alterar el catálogo productivo.
- **RLS de las tablas base de catálogo no verificada:** la consulta anónima devuelve 30 activos, pero eso lo garantiza el `WHERE activo = true` de la RPC, no RLS. No se pudo leer `pg_class.relrowsecurity` de `lugares`/`imagenes_lugar` con la publishable key; queda como verificación pendiente para el administrador.
- **Carrera del despachador:** la revisión sugirió que una invalidación entre la lectura y el `UPDATE` de `cola_embeddings` podría gastar un intento. El `FOR UPDATE` de la fila y el reseteo de `intentos` en `invalidar_embedding` la mitigan; no se reprodujo ni se cambió el despachador.
- **Guardas de nombre exactas:** si un lugar se renombra legítimamente, reejecutar `preparar_catalogo_lote_*` aborta con `UUID ocupado por otro lugar`. Es deliberado para que un humano revise; no se relajó la guarda.
- **Base no reproducible:** sigue faltando el esquema base de las nueve tablas; se necesita un `pg_dump --schema-only` autorizado. Es la brecha estructural más importante y no se puede cerrar sin ese insumo.
- **Políticas de cuentas:** `perfiles`/`favoritos` quedan con RLS y sin políticas; cualquier pantalla de cuenta futura debe versionar políticas antes de usarlas.

## Despliegue sugerido

1. Revisar el historial remoto y hacer respaldo lógico antes de tocar producción.
2. Desplegar primero el worker v5 actual. La migración `20261130210000_endurecer_backend.sql` impide que el worker v4 legacy reclame trabajos con `revision_sync`; si aún queda un v4 como único worker, la cola se detendrá por diseño.
3. Aplicar `20261130205900_extensiones_backend.sql`. Si `pg_net`/`pgcrypto` no están disponibles o no están en `extensions`, esta migración falla sola y no aplica RLS ni v1.
4. Aplicar `20261130210000_endurecer_backend.sql` en una ventana de baja carga. Usa `lock_timeout = 5s` para no bloquear el endpoint híbrido ni el worker; si el lock no se obtiene, reintenta en otra ventana.
5. Desplegar `supabase/config.toml` junto con las funciones para conservar `verify_jwt = false`.
6. Ejecutar `verificar_endurecimiento.sql`, `verificar_sincronizacion_embeddings.sql` y `node scripts/ranking-smoke.mjs`; después una llamada controlada a `/test` y al endpoint híbrido.
7. No ejecutar `publicar_catalogo_lote_*` de nuevo salvo que se quiera revalidar; las guardas de `preparar_*` abortan si hay un UUID ocupado por otro nombre.
