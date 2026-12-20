# Repository Guidelines

## Project Overview

QuePlan! es un prototipo de app híbrida para descubrir lugares en Cancún, construido con Ionic React, React, TypeScript, Vite y Capacitor. El frontend está parcialmente integrado: Inicio, Plan, Mapa y `/test` consultan Supabase; Detalle consulta el lugar en Supabase por UUID; cualquier otro ID muestra «Lugar no encontrado». Perfil guarda preferencias opcionales en `localStorage`.

Estado actual del backend (revisión de diciembre de 2026; la última comprobación de datos fue el 1 de diciembre de 2026):

- Supabase tenía **30 lugares activos** (31 registros; el Planetario Ka’Yok’ está inactivo por remodelación) y cinco categorías. El repo no incluye un seed versionado de la taxonomía ni de los 6 lugares base: reponerlos en una base limpia requiere los scripts operativos y datos externos.
- El catálogo público usa la RPC `public.buscar_lugares_v2`; la RPC `public.buscar_lugares` se conserva para clientes publicados.
- `/test` ofrece búsqueda híbrida con pgvector y ranking V2 explicable. Plan (¿Qué plan?) usa ese recomendador con respaldo en V2; Inicio usa solo V2 (filtros estructurados, sin cuota). Plan también puede guardar una solicitud en Preferences y reenviarla al reconectar.
- Los embeddings se generan con la Edge Function `generar-embedding-lugar`, una cola en PostgreSQL y un cron cada minuto. La sincronización ante ediciones ya está implementada.
- No hay cuentas, favoritos persistentes ni historial de planes en el servidor.

Trata `docs/MVP_QUEPLAN.md` como alcance objetivo, no como evidencia de funcionalidades entregadas. La sección de avances de `README.md` está desactualizada; confirma el comportamiento en `src/` y `supabase/`. `docs/PLAN_DE_COMMITS.md` es una propuesta histórica, no el flujo vigente.

## Architecture & Data Flow

- `src/main.tsx` carga Ionic, el tema y React; `src/App.tsx` define el router y `AppShell`; `src/app/tabs/tabs.page.tsx` contiene Explorar, ¿Qué plan? y Mapa.
- Rutas principales: `/` redirige a `/explore`; `/places/:placeId` muestra la ficha remota (solo UUID); `TabsPage` sirve `/explore`, `/plan`, `/map`, `/profile` y `/test`. Perfil y `/test` no tienen tab ni enlace en el sidebar; `/test` se abre por URL.
- Inicio (`/explore`) llama `loadHomeCatalog`, que envuelve `searchCatalog` (V2) y guarda hasta diez respuestas por combinación de filtros en Preferences durante 24 h; los filtros son categoría, intención, compañía, perfil (audiencia) y presupuesto máximo (`src/app/data/catalog-options.ts`). «Restablecer» limpia filtros y texto. La búsqueda de texto filtra en local con `matchesCatalogText`. Detalle consulta Supabase por UUID (con caché de 24 h en Preferences) y su CTA abre Google Maps con las coordenadas del lugar, o con la dirección si faltan; su botón «Volver» regresa al origen o a `/explore`. Perfil (`/profile`) ofrece los mismos filtros que Inicio con el componente `ChoiceGroup` (selección única y opcional: tocar de nuevo la quita), más un texto libre con ideas sugeridas; guarda slugs y `query` en `queplan-plan-preferences-v2` (`plan-preferences.service.ts`, que descarta valores fuera de las allowlists e ignora el formato antiguo de etiquetas). Plan lee esas preferencias (`toCatalogFilters`) y llama `loadPlanRecommendations` (`plan-recommendations.service.ts`): búsqueda híbrida (hasta 50 candidatos, `rankingVersion: 2`) y V2 en paralelo; el texto libre solo viaja a la híbrida (V2 se consulta sin `query` para no vaciar el pool). Muestra hasta 3 recomendaciones; con GPS las reordena localmente (`applyPlanLocation`) sin repetir la consulta híbrida. Si la híbrida falla (429, red, respuesta), las 3 recomendaciones salen de V2 con motivos verificables y los lugares que mencionan el texto suben primero. “Sorpréndeme” elige un lugar fuera de las recomendaciones y se oculta si no quedan candidatos alternativos. Plan solo vuelve a consultar si cambian las preferencias o con Reintentar, para no gastar cuota híbrida. Sin red, Plan omite esas consultas y ofrece `CatalogPlanRequest` para guardar la solicitud en una cola persistente; el texto libre no se guarda offline. Al reconectar, `OfflinePlanQueue` la reenvía con backoff y muestra el resultado. Solo, Familia y Explorar no tienen lugares etiquetados: muestran el estado vacío.
- `/test` llama `catalog.service.ts`, que consulta `public.buscar_lugares_v2` mediante `fetch` y limita la respuesta a 50; la búsqueda textual se aplica localmente sobre esos resultados. El botón de búsqueda híbrida llama `hybrid-search.service.ts` y envía `rankingVersion: 2` a la Edge Function. La pantalla muestra similitud, score y razones.
- Mapa usa `map.service.ts` y `places.service.ts` para consultar lugares con `ubicacion` en Supabase y dibujarlos con Leaflet/OpenStreetMap. La ficha remota también usa `places.service.ts`.
- `searchCatalog` descarta en cliente, con `matchesBudget`, filas sin precio o fuera de rango cuando hay presupuesto (misma regla que V2).
- `catalog-adapter.ts` traduce el DTO remoto al modelo de UI; no inventa rating, reseñas ni distancia. El detalle solo acepta UUID y consulta el lugar en Supabase; un ID no UUID, inexistente o inactivo (oculto por RLS) muestra “Lugar no encontrado”. No hay fichas de demostración.
- Preferencias y tema persisten en `localStorage`; el tema compartido usa `useSyncExternalStore`. GPS es una lectura puntual tras acción explícita en `/test`, Mapa y Plan. Elegir una zona en Mapa centra la vista. Plan usa la ubicación para ordenar candidatos en el dispositivo. No persiste ni envía coordenadas. La cola de planes, la caché de catálogo/fichas y su TTL de 24 h usan `@capacitor/preferences`; la reconexión usa `@capacitor/network`.
- Los controles visibles no siempre tienen comportamiento implementado. Revisa handlers antes de ampliar o describir filtros, enlaces, favoritos, compartir, llamadas o carga de fotos como funcionales.

### Backend

- `public.buscar_lugares_v2` filtra por categoría, compañía, intención, público y presupuesto estricto. Devuelve nombres y slugs de categorías/etiquetas, coordenadas, portada y rutas de imágenes. Está limitada a 1–50 filas.
- Las políticas RLS de `imagenes_lugar`, `lugar_categoria` y `lugar_etiqueta` solo exponen filas de lugares con `activo = true` (`20261218120000`); el bucket `imagenes-lugares` se crea o actualiza con límites de 5 MB y tipos JPEG/PNG/WebP (`20261218120500`). Los objetos ya subidos a Storage deben retirarse operativamente al despublicar un lugar.
- `public.buscar_lugares_hibrido` toma hasta 50 candidatos de V2, calcula similitud coseno con `gte-small` (384 dimensiones) y devuelve `modo`, `motivo_fallback`, `similitud` y los campos de V2. Ignora vectores nulos, sin hash o con dimensión distinta de 384 sin abortar la consulta. Solo `service_role` puede ejecutarla.
- La Edge Function `buscar-lugares-hibrido` es pública (`verify_jwt = false` en `supabase/config.toml`), valida tamaño/campos/slugs/presupuestos, aplica el ranking V2 opcional y consume 6 solicitudes/minuto y 60/día por cliente (hash SHA-256 salado del grupo de red, `QUOTA_HASH_SALT`) más la cuota global de 30 solicitudes/minuto y 500/día. No acepta vectores del cliente. CORS está cerrado a los orígenes conocidos (`capacitor://localhost`, `https://localhost` y desarrollo en loopback) y `ALLOWED_ORIGINS` los amplía; no hay comodín.
- La Edge Function `generar-embedding-lugar` también usa `verify_jwt = false`, pero exige un token de trabajo de un solo uso. Solo `service_role` puede reclamar y publicar trabajos.
- Triggers de `lugares`, `lugar_categoria`, `lugar_etiqueta`, `categorias` y `etiquetas` invalidan el hash del embedding y encolan una revisión. `despachar_embeddings` procesa hasta 6 trabajos por minuto, con hasta 5 intentos, backoff exponencial, vencimiento de 10 minutos y purga de trabajos terminados con más de 30 días. Los fallos transitorios (inferencia caída, 408/429/5xx de PostgREST) se reprograman sin consumir intento, hasta tres veces por revisión.
- `public.reclamar_trabajo_embedding` es legacy y solo reclama trabajos sin `revision_sync`; los trabajos nuevos usan `public.reclamar_trabajo_embedding_v2`.
- Los 24 lugares de los lotes 1–4 se cargaron con scripts operativos `supabase/scripts/preparar_catalogo_lote_*`, `completar_datos_lote_*` y `publicar_catalogo_lote_*`; los otros 6 son el seed base existente. No son migraciones ni se ejecutan en `db reset`.

## Key Directories

- `src/app/pages/`: pantallas (`home`, `what-plan`, `map`, `my-profile`, `place-detail`, `test`).
- `src/app/components/`: componentes Ionic y UI reutilizable; CSS Modules co-localizados.
- `src/app/services/`: acceso a Supabase, `localStorage`, tema, geolocalización y recomendaciones locales.
- `src/app/data/`, `types/`, `hooks/`: datos/adaptadores, modelos y hooks compartidos.
- `src/app/theme/`: `variables.css` y la paleta V4.
- `supabase/migrations/`: cambios SQL versionados; no reescribas migraciones históricas.
- `supabase/functions/`: Edge Functions (`buscar-lugares-hibrido`, `generar-embedding-lugar`).
- `supabase/scripts/`: scripts operativos de catálogo, cola, cron y QA SQL.
- `supabase/config.toml`: configuración versionada de Supabase CLI y `verify_jwt` por función.
- `scripts/`: utilidades de permisos nativos y smoke tests desde la raíz.
- `docs/` y `.github/workflows/`: alcance/guías y automatización CI.

## Development Commands

```bash
npm ci
npm run dev            # Vite, host 0.0.0.0:5173
npm run typecheck      # tsc --noEmit
npm run build          # tsc --noEmit + Vite → dist/
npm run preview        # Vite Preview, host 0.0.0.0:4173 por defecto
```

Comandos nativos: `npm run android:init` / `npm run ios:init` crean la plataforma; ejecútalos solo si el directorio correspondiente no existe. Para cambios posteriores usa `npm run android:sync` / `npm run ios:sync`; `android:open` / `ios:open` abre el proyecto. Android requiere JDK 21 y Android SDK 36; iOS requiere macOS y Xcode 26+. Las carpetas generadas `android/` e `ios/` no están ignoradas por `.gitignore`; confirma antes de generarlas. Consulta `docs/CAPACITOR_ANDROID.md` y `docs/CAPACITOR_IOS.md`.

Backend: la CLI de Supabase se instala aparte. El esquema base recuperado del historial de producción está en `20261020010139_crear_esquema_mvp_queplan.sql`. `supabase/config.toml` versiona la configuración de funciones. Para QA SQL usa el proyecto enlazado o un PostgreSQL desechable; no ejecutes scripts de publicación ni migraciones sobre producción sin revisar el historial. Las migraciones se aplican en orden y no se repiten; la migración de extensiones (`20261130205900`) debe ir antes que la de endurecimiento (`20261130210000`). Las Edge Functions requieren desplegar también `supabase/config.toml` para conservar `verify_jwt = false`; si usas la CLI, revisa `supabase functions deploy` y el proyecto enlazado.

## Code Conventions & Common Patterns

- Escribe código, nombres e identificadores en inglés; UI, mensajes de error y documentación en español. TypeScript es `strict`, con `noUnusedLocals` y `noUnusedParameters`; evita `any`.
- Usa kebab-case, páginas `*.page.tsx`, servicios `*.service.ts` y componentes funcionales con hooks. Mantén `name.module.css` junto al componente. Prefiere controles y navegación de Ionic; conserva accesibilidad con labels/roles y teclado en UI personalizada.
- Mantén I/O fuera de las vistas. Los servicios existentes usan tanto funciones exportadas como una clase (`PlacesService`): sigue el patrón cercano en vez de crear una abstracción nueva. Al convertir DTOs de Supabase a modelos de UI, usa adaptadores.
- Para solicitudes cancelables usa `AbortSignal`; trata errores como `unknown` y estrecha el tipo. En UI remota separa carga, error y vacío; `/test` es el ejemplo existente más completo. No asumas que todas las pantallas ya manejan esos estados.
- La app usa estado local; no añadas Redux/Zustand u otra dependencia sin necesidad y consulta antes de agregar paquetes. No edites `package-lock.json` a mano.
- Estilos con CSS Modules y tokens existentes de `src/app/theme/variables.css`; evita colores directos, medidas fijas fuera de los tokens, estilos inline y librerías nuevas. Antes de cambiar colores, lee `src/app/theme/queplan-v4-paletas.md`; usa los tokens de espaciado/tamaño definidos y mantén light y dark (`.ion-palette-dark`) coherentes. El modo inicial es claro y no sigue automáticamente el tema del sistema.
- Los campos de texto (`ion-input`, `ion-textarea`, `ion-searchbar`, `input`/`textarea` nativos) reciben colores legibles en oscuro desde `src/app/theme/form-fields.css` (especificidad 0; un CSS Module puede sobrescribirlos). `--qp-surface-input` es blanco en ambos temas: si la usas, pinta texto, placeholder e iconos con `--qp-text-input`, nunca con tokens que cambian de tema como `--qp-text-primary`. Ionic declara las variables de `ion-searchbar` (`--background`, `--color`…) en el propio elemento con la misma especificidad que una clase y se carga después: para que las de un CSS Module apliquen en oscuro, repite el selector como `:global(.ion-palette-dark) .clase` (ver `search-field.module.css`).
- Para cambios de esquema, añade una migración; no reescribas migraciones históricas. Sigue `CONTRIBUTING.md` para ramas `feature/`, `fix/`, `docs/`, `chore/`, commits Conventional Commits y PR. No hagas commit ni push salvo que se solicite.

### Backend conventions

- Usa `SECURITY INVOKER`, `SET search_path = ''` y nombres calificados por esquema en funciones nuevas. Concede `EXECUTE` solo a `service_role` para funciones internas; revoca `PUBLIC`, `anon` y `authenticated`.
- No pongas `service_role` ni claves secretas en el cliente. Las funciones Edge pueden usar `SUPABASE_SERVICE_ROLE_KEY` solo del entorno del servidor.
- Valida en la Edge Function el tamaño del cuerpo, la allowlist de campos, los slugs, los enteros y los límites antes de llamar a la base.
- Habilita RLS en tablas nuevas. Las políticas por propietario de `perfiles` y `favoritos` están en la migración base. Conserva el aislamiento por fila si agregas autenticación o modificas esas políticas.
- Mantén los scripts operativos idempotentes en el caso normal y con guardas: `BEGIN`/`COMMIT`, verificación de conteos, portadas/coordenadas/categorías/etiquetas antes de publicar y guardas de UUID/nombre duplicado. Si un UUID existe con otro nombre, la guarda aborta a propósito para revisión manual; no la relajes sin comprobar el negocio.
- No cambies el contrato de respuesta de V2, híbrido o `rankingVersion` sin actualizar el frontend y los smoke tests. `rankingVersion` es opt-in: sin él se conserva el contrato V1.
- `reclamar_trabajo_embedding` (v1) se conserva solo para trabajos legacy sin `revision_sync`; no lo uses para trabajos nuevos.

## Important Files

- `src/main.tsx`, `src/App.tsx`, `src/app/tabs/tabs.page.tsx`: arranque, shell y rutas.
- `src/app/pages/test/test.page.tsx`, `src/app/services/catalog.service.ts`, `hybrid-search.service.ts`: verificación manual, catálogo V2 y búsqueda híbrida.
- `src/app/services/places.service.ts`, `map.service.ts`, `src/app/components/osm-map/osm-map.tsx`: lectura de lugares, detalle remoto y visualización de pines.
- `src/app/data/plan-options.ts`, `catalog-adapter.ts`, `catalog-validation.ts`: opciones locales, validación y conversión al modelo de UI.
- `src/app/services/plan-preferences.service.ts`, `theme.service.ts`, `geolocation.service.ts`: persistencia y APIs del dispositivo.
- `src/app/theme/variables.css`, `src/app/theme/queplan-v4-paletas.md`: tokens y referencia visual.
- `supabase/migrations/20261129234928_contrato_catalogo_v2.sql`: contrato V2.
- `supabase/migrations/20261130023845_busqueda_vectorial_hibrida.sql`: RPC híbrida y cuota.
- `supabase/migrations/20261130030101_sincronizacion_embeddings.sql`: cola, triggers, despachador y publicación atómica.
- `supabase/migrations/20261130205900_extensiones_backend.sql`: crea/verifica pg_net y pgcrypto en `extensions`.
- `supabase/migrations/20261130210000_endurecer_backend.sql`: RLS de perfiles/favoritos/embeddings y separación legacy/v2.
- `supabase/functions/buscar-lugares-hibrido/index.ts`, `ranking.mjs`: endpoint público y ranking V2.
- `supabase/functions/generar-embedding-lugar/index.ts`: worker de embeddings.
- `supabase/config.toml`: `verify_jwt = false` para las dos funciones.
- `supabase/scripts/probar_sincronizacion_embeddings.sql`, `verificar_sincronizacion_embeddings.sql`, `verificar_endurecimiento.sql`: QA SQL transaccional, cobertura y regresión de RLS/legacy.
- `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `capacitor.config.ts`: dependencias, scripts y configuración.
- `.env.example`: `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. `VITE_*` se expone al cliente; el catálogo necesita esas variables en runtime (el build puede terminar sin ellas). No uses ni publiques claves secretas.
- `CONTRIBUTING.md`: flujo de contribución vigente. `README.md` contiene contexto útil, pero sus avances fechados pueden estar obsoletos.

## Runtime/Tooling Preferences

- Usa Node.js 22 o superior (requisito de `@capacitor/cli`) y npm con `npm ci`. El repositorio no fija la versión de Node/npm mediante `engines`, `packageManager` ni archivo de versión.
- TypeScript no tiene alias de imports; conserva imports relativos. Vite usa su configuración mínima y genera `dist/`, también usado por Capacitor.
- No hay ESLint, Prettier ni runner de pruebas declarado. Los workflows de GitHub tienen triggers limitados; consulta `.github/workflows/` antes de asumir que un cambio ejecutará CI.
- El backend requiere PostgreSQL con PostGIS, pgvector, pg_cron, pg_net y pgcrypto. Para pruebas locales se puede usar Docker; no uses la base compartida para QA destructivo.

## Testing & QA

- No hay suite de unit/integration tests ni comando `npm test`, `lint` o `format`. Ejecuta `npm run typecheck` para comprobar tipos y `npm run build` para typecheck + build; el repositorio requiere `npm run build` antes de terminar una tarea.
- `/test` es una pantalla de QA manual, no una suite. Las pruebas automatizadas son `scripts/backend-smoke.mjs`, `scripts/catalog-smoke.mjs`, `scripts/home-smoke.mjs`, `scripts/plan-smoke.mjs`, `scripts/profile-smoke.mjs`, `scripts/place-detail-smoke.mjs`, `scripts/geolocation-smoke.mjs`, `scripts/hardware-back-smoke.mjs`, `scripts/offline-plan-smoke.mjs`, `scripts/offline-plan-ui-smoke.mjs`, `scripts/hybrid-smoke.mjs`, `scripts/distance-ranking-smoke.mjs`, `scripts/hybrid-transport-smoke.mjs`, `scripts/plan-recommendations-smoke.mjs`, `scripts/catalog-cache-smoke.mjs`, `scripts/native-config-smoke.mjs`, `scripts/uuid-smoke.mjs`, `scripts/worker-error-smoke.mjs` y `scripts/seguridad-sql-smoke.mjs`; las que usan navegador requieren Playwright/Chromium instalados aparte y Preview en `127.0.0.1:4173`. `catalog-smoke.mjs` usa el catálogo Supabase real y está acoplada a nombres/datos concretos; `home-smoke.mjs`, `plan-smoke.mjs`, `profile-smoke.mjs`, `offline-plan-ui-smoke.mjs` y `place-detail-smoke.mjs` simulan las respuestas de Supabase (Plan también simula la Edge Function y no consume cuota). `offline-plan-smoke.mjs` prueba la cola sin navegador ni red.
- `node scripts/ranking-smoke.mjs` prueba el ranking V2 puro, sin red ni cuota. `hybrid-smoke.mjs` consume la Edge Function real y la cuota global; úsalo con moderación y solo por `workflow_dispatch`. `native-config-smoke.mjs` prueba los scripts de configuración Android/iOS; `catalog-cache-smoke.mjs` cubre la caché de catálogo con `AbortSignal` de WebKit antiguo. `node --test scripts/seguridad-sql-smoke.mjs` valida en PostgreSQL embebido (`@electric-sql/pglite`, ya en `devDependencies`) la cuota por cliente, las políticas de cuentas y los límites del bucket; `node --experimental-strip-types --test scripts/hybrid-quota-smoke.mjs` valida la identificación del cliente (IPv4, IPv6 por /64 y ausencia de cabeceras) con `Deno` simulado.
- Con Playwright instalado, `npm run test:browser` ejecuta los smokes de navegador con respuestas simuladas y levanta Preview temporalmente. Para un smoke individual, inicia `npm run preview -- --host 127.0.0.1 --port 4173` y ejecuta el script en otra terminal. Si no tienes Chromium de Playwright, define `PLAYWRIGHT_CHROMIUM_EXECUTABLE` con la ruta de Chrome/Chromium. CI instala Playwright ad hoc; no forma parte de las dependencias del proyecto.
- QA SQL: `probar_sincronizacion_embeddings.sql` es transaccional y no debe persistir datos; `verificar_sincronizacion_embeddings.sql` y `verificar_embeddings.sql` son de solo lectura; `verificar_endurecimiento.sql` comprueba RLS y que la función legacy no reclame trabajos v2, y revierte sus inserts. No los ejecutes en producción sin revisar el alcance.
- Los workflows de `main` usan acciones fijadas por SHA y `permissions: contents: read`; en PRs de forks los pasos contra Supabase real se omiten si no hay secretos y nunca se usa el proyecto de producción como respaldo. `catalog-ci.yml` ejecuta typecheck, build, auditoría de dependencias, ranking, configuración nativa, validación de `config.toml`, cuotas y políticas SQL y smokes de web/GPS (el híbrido real solo por `workflow_dispatch` con secretos); **no aplica migraciones ni despliega/prueba las Edge Functions del PR**. El workflow de iOS solo se dispara con cambios nativos, dependencias o GPS. Inspecciona el `on:` del workflow relevante y reporta solo checks realmente ejecutados.
- El esquema de las nueve tablas originales está versionado. El catálogo de producción se carga aparte con scripts operativos; no hay seed versionado de taxonomía ni de los 6 lugares base, así que un `db reset` limpio no reproduce el catálogo completo. Para reproducirlo, consulta `docs/CATALOGO_SUPABASE.md`.
- Límites conocidos: la búsqueda textual filtra localmente sobre 50 filas; la híbrida rankea 50 candidatos; la cuota se limita por cliente (6/min, 60/día) con techo global (30/min, 500/día) y todavía no por identidad; los lugares con `precio_max_mxn` nulo quedan fuera de cualquier filtro de presupuesto. El worker `generar-embedding-lugar` sigue siendo público con `verify_jwt = false` y valida el token contra la base antes de rechazarlo (QP-05); el despachador acepta cualquier URL `*.supabase.co` con el formato esperado y solo debe ejecutarlo `service_role`. El texto libre de Perfil se guarda en `localStorage` sin vencimiento y se envía a la búsqueda híbrida; «Limpiar» lo borra.
