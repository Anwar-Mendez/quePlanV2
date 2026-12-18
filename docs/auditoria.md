# Auditoría del backend — 30 de noviembre de 2026

Esta auditoría corresponde a la rama `fix/auditoria-backend` y cubre las migraciones, los scripts, las Edge Functions y el workflow de catálogo. Las pruebas HTTP de la auditoría inicial consumieron cuota del endpoint híbrido. La segunda revisión consultó únicamente metadatos de producción.

La [revisión del 10 de diciembre](auditorias/2026-12-01/REMEDIACION.md#2-políticas-rls-de-cuentas) recuperó el esquema base, incluidas las políticas de cuentas, y concilió en el repositorio las ocho versiones del historial de Supabase FK.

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
| Media (seguridad) | El esquema de prueba tenía RLS desactivada en `perfiles` y `favoritos`, con permisos de escritura para `authenticated`. | Ocurrió en el esquema mínimo local. Producción ya tiene RLS en ambas tablas y en `embeddings_lugar`, además de políticas por propietario en las dos tablas de cuentas. | La migración hace explícita la activación de RLS y conserva las políticas existentes. `verificar_endurecimiento.sql` comprueba si RLS se aplica bajo el rol `authenticated`. |
| Media | El despachador requiere `pg_net` y `pgcrypto`, que faltaban en las migraciones locales previas. | Producción ya tiene ambas extensiones registradas en `extensions`. El script inicial podía aceptar firmas incompatibles o pasar sin `gen_random_bytes`. | `20261130205900_extensiones_backend.sql` instala las extensiones faltantes y comprueba las firmas requeridas antes de continuar. |
| Media | `preparar_catalogo_lote_1.sql` y `lote_2.sql` no detectaban un UUID ya ocupado por otro nombre; `ON CONFLICT (id) DO NOTHING` lo silenciaba. | Con una fila renombrada, el script anterior terminó con `exit=0`; el nuevo aborta con `UUID ocupado por otro lugar`. | Guarda de UUID/nombre en ambos scripts. Prueba RED (exit 0) → GREEN (exit 3). |
| Media (QA) | El QA podía pasar con cero reclamos incluso sin haber insertado un trabajo. También rechazaba las políticas legítimas de producción. | El script anterior solo comprobaba que hubiera un lugar disponible antes del insert y fallaba al encontrar políticas de propietario. | La prueba usa un lugar propio dentro de la transacción, comprueba RLS y permisos efectivos y prueba ambos caminos de reclamo con `service_role`. |
| Baja (CI) | El workflow no ejecutaba ninguna prueba del backend; solo compilaba el frontend y probaba contra el Supabase compartido. | `catalog-ci.yml` no incluía `ranking-smoke` ni validación de `config.toml`. | Se agregaron ambos pasos. Sigue sin aplicar migraciones ni desplegar/probar Edge Functions; se documenta como límite. |
| Baja (documentación) | `AGENTS.md`, `CATALOGO_SUPABASE.md`, `PIPELINE_EMBEDDINGS.md` y `SINCRONIZACION_EMBEDDINGS.md` describían seis lugares, worker v4 o ausencia de recomendador. | Comparación contra el código y producción (30 activos, V2, híbrido, worker v5). | Documentación actualizada; el detalle histórico se conserva con fecha. |
| Bloqueada | El repositorio carece de una migración base con las nueve tablas y las políticas. Los 24 lugares añadidos en los lotes viven en scripts operativos. | La primera migración hace `ALTER TABLE public.lugares` y falla en una BD vacía. El remoto registra una migración inicial que falta en el repo. | Queda pendiente recuperar y revisar el esquema base y reconciliar los historiales. |
| Limitación | Cuota global (30/min, 500/día), 50 candidatos y lugares con `precio_max_mxn` nulo excluidos de filtros de presupuesto. | Código de `reservar_busqueda_hibrida`, `buscar_lugares_hibrido` y datos de producción (4 activos con máximo nulo). | Se documentan; no se cambian porque afectan el contrato y el costo de inferencia. |

## Código muerto y variables

- `public.buscar_lugares` (V1) y `public.reclamar_trabajo_embedding` (v1) se conservan deliberadamente por compatibilidad con clientes/workers publicados. No son código muerto; ahora v1 está acotada a trabajos legacy.
- En la revisión manual no se identificaron variables sin usar en las funciones SQL ni en las Edge Functions. `ranking.mjs` y `probar_sincronizacion_embeddings.sql` usan todas sus variables.
- `supabase/scripts/encolar_embeddings.sql` y `programar_embeddings.sql` siguen llevando la URL del proyecto concreto; es una limitación operativa documentada, no un error de ejecución para este entorno. La programación con `cron.schedule` es idempotente por nombre (probado: dos ejecuciones dejan un solo job).

## Verificación de la auditoría inicial

- Las seis migraciones existentes y las dos de la rama se probaron sobre un esquema base mínimo armado para la prueba.
- Lotes 1–4: preparar, completar y publicar; resultado **30 activos / 31 registros** en la BD de prueba.
- `probar_sincronizacion_embeddings.sql`: `QA transaccional OK` con rollback.
- Regresión v1: trabajo con `revision_sync` no reclamado (`0` filas) tras la migración.
- En el esquema mínimo de la auditoría inicial, `authenticated` perdió acceso a las filas de `perfiles` al habilitar RLS sin políticas.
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

## Segunda revisión

- PostgreSQL 19 desechable con PostGIS, pgvector, pg_cron y pgcrypto reales. Se usó un sustituto local de `pg_net` con la firma de producción, sin tráfico HTTP. Se verificó que la migración de extensiones se detiene cuando falta `gen_random_bytes` o la firma de `http_post` es incompatible.
- El QA de endurecimiento pasó con políticas de propietario presentes. Detectó regresiones inducidas al desactivar RLS, conceder `EXECUTE` a `anon` y permitir que el reclamo legacy acepte trabajos v2. También pasó el QA transaccional de sincronización. Ambos scripts revirtieron los datos de prueba.
- Se prepararon dos veces los cuatro lotes y se publicaron en el catálogo de prueba, con 30 activos de 31 registros. Los lotes 1 y 2 rechazaron por separado un UUID ocupado y un nombre duplicado bajo otro UUID.
- Pasaron `npm run typecheck`, `npm run build`, el smoke de ranking y la validación de `config.toml`. Vite mantuvo el aviso por el tamaño del chunk principal.
- Las consultas de solo lectura confirmaron que RLS se aplica en `lugares` e `imagenes_lugar`. La política de lectura de `lugares` exige `activo = true`; la de `imagenes_lugar` permite la lectura pública.
- Las migraciones `20261130205900` y `20261130210000` siguen pendientes en Supabase FK. Los nombres de las migraciones locales `20261020000000` y `20261102000000` aparecen en el historial remoto con las versiones `20261020020849` y `20261129234917`. El remoto también registra `20261020010139_crear_esquema_mvp_queplan` y `20261028140341_enable_pg_net_for_image_storage_import`, que faltaban en el repositorio en ese momento; se recuperaron del historial remoto el 10 de diciembre (véase [REMEDIACION.md](auditorias/2026-12-01/REMEDIACION.md)). Antes de ejecutar `supabase db push`, contrasta el SQL y concilia el historial con el entorno enlazado.

## Observaciones pendientes

- **Filtro de compañía degenerado en los datos:** los lotes 1–4 etiquetan cada lugar con `pareja` y `amigos` a la vez, así que el filtro de compañía no discrimina en 24 de 30 lugares. Corregirlo requiere una revisión editorial lugar por lugar y un script de actualización; no se hizo a ciegas para no alterar el catálogo productivo.
- **Carrera del despachador:** la revisión sugirió que una invalidación entre la lectura y el `UPDATE` de `cola_embeddings` podría gastar un intento. El `FOR UPDATE` de la fila y el reseteo de `intentos` en `invalidar_embedding` la mitigan; no se reprodujo ni se cambió el despachador.
- **Guardas de nombre exactas:** si un lugar se renombra legítimamente, reejecutar `preparar_catalogo_lote_*` aborta con `UUID ocupado por otro lugar`. Es deliberado para que un humano revise; no se relajó la guarda.
- **Respaldo de producción:** el esquema base y las políticas de cuentas ya se recuperaron del historial remoto. El respaldo del estado actual con `pg_dump --schema-only` sigue pendiente antes de desplegar.

## Despliegue sugerido

1. Contrastar el historial conciliado con el entorno de destino y hacer un respaldo lógico antes de aplicar las migraciones pendientes.
2. Confirmar que se ejecuta el worker v5 o desplegarlo primero. La CLI lee `verify_jwt = false` de `supabase/config.toml` al desplegar las funciones. El worker v4 deja de poder reclamar trabajos con revisión.
3. Aplicar `20261130205900_extensiones_backend.sql`. Un fallo de dependencias detiene el despliegue antes de aplicar la migración siguiente.
4. Aplicar `20261130210000_endurecer_backend.sql` en una ventana de baja carga. `lock_timeout = 5s` limita cuánto espera cada intento de adquirir un bloqueo.
5. Ejecutar `verificar_endurecimiento.sql` y el QA transaccional de sincronización en un entorno de prueba. La cobertura de producción se puede consultar con `verificar_sincronizacion_embeddings.sql`.
