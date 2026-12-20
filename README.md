# QuéPlan! — recomendaciones de experiencias locales

Aplicación móvil híbrida desarrollada como proyecto integrador de **Desarrollo de Aplicaciones Híbridas**. Ayuda a residentes y visitantes de Cancún, Quintana Roo, a decidir dónde ir y qué hacer mediante un catálogo de lugares reales, filtros y recomendaciones contextualizadas, sin exigir una cuenta.

**Estado del proyecto:** MVP integrado en `main`, con validación y cierre de entregables en curso. Esta descripción se basa en el código revisado en diciembre de 2026; no certifica que todos los cambios de backend estén desplegados ni que todos los dispositivos físicos hayan sido probados.

## Alcance del MVP

El objetivo es facilitar la elección de experiencias de acuerdo con el perfil (residente o visitante), la compañía, la intención, el presupuesto estimado por persona y la ubicación opcional. El catálogo inicial se amplió hasta el criterio de entrega de al menos 30 lugares.

| Funcionalidad | Implementación integrada |
| --- | --- |
| Inicio y exploración | Catálogo real de Supabase, búsqueda textual, filtros combinables, imágenes del catálogo, estados de carga, error y vacío. |
| Perfil | Preferencias opcionales de categoría, compañía, intención, público, presupuesto y texto libre; no exige registro. |
| ¿Qué plan? | Hasta tres recomendaciones con filtros estructurados, similitud semántica y razones vinculadas a los datos del lugar. Respaldo por catálogo cuando falla la búsqueda híbrida. |
| Sorpréndeme | Selección de una opción del conjunto de candidatos compatible con el contexto; utiliza la imagen del lugar cuando está disponible. |
| Mapa | Leaflet y OpenStreetMap, destinos de referencia y pines del catálogo; GPS opcional y centrado por ubicación. |
| Cercanía | Orden local de recomendaciones combinando afinidad y distancia cuando el usuario habilita GPS. |
| Ficha | Datos del lugar real por UUID, descripción, dirección, precios aproximados, categorías, fotos y enlace de indicaciones en Google Maps. |
| Sin conexión | Caché limitada de catálogo y fichas; registro local y reenvío de solicitudes estructuradas de plan al recuperar conexión. |
| Experiencia móvil | Tema claro/oscuro, componentes Ionic, navegación y manejo del botón de retroceso nativo; preparación Android e iOS. |

En la revisión de Supabase del 1 de diciembre se observaron **30 lugares activos y 30 embeddings válidos**. Es una evidencia puntual, no un contador permanente.

La selección de zona en el mapa no constituye un filtro geográfico estricto de la RPC. Los precios son aproximados, las coincidencias dependen de la clasificación del catálogo y la disponibilidad de datos, y el resultado semántico no garantiza satisfacción.

**Fuera del alcance obligatorio:** registro de cuentas, historial personal en servidor, pagos, reservas, reseñas reales, chatbot, navegación GPS propia e itinerarios complejos. «Arma mi plan» queda como mejora opcional. Consulta la [definición formal del MVP](docs/MVP_QUEPLAN.md).

## Arquitectura

```mermaid
flowchart TD
    A["Ionic React + TypeScript + Capacitor"] --> B["Servicios de catálogo y recomendaciones"]
    A --> C["GPS opcional y ranking local"]
    A --> D["Preferences + Network: caché y cola"]
    B --> E["Supabase Data API / RPC V2"]
    B --> F["Edge Function: buscar-lugares-hibrido"]
    F --> G["Inferencia gte-small"]
    F --> H["RPC híbrida y pgvector"]
    E --> I["PostgreSQL + RLS"]
    H --> I
    B --> J["Storage: imágenes del catálogo"]
    I --> K["Cola de embeddings"]
    K --> L["pg_cron + pg_net"]
    L --> M["Edge Function: generar-embedding-lugar"]
    M --> G
    M --> I
    A --> N["Leaflet / OpenStreetMap y Google Maps externo"]
```

| Capa | Tecnología |
| --- | --- |
| Interfaz | Ionic React 8, React 19, TypeScript 5, Vite 6 |
| Navegación | Ionic React Router / React Router 5 |
| Plataforma móvil | Capacitor 8, Android e iOS |
| Servicios y persistencia | Supabase, PostgreSQL, PostgREST, RLS, Storage |
| Recomendación | Supabase Edge Functions, modelo `gte-small` (384 dimensiones), pgvector |
| Mapas y ubicación | Leaflet 1.9, OpenStreetMap, Google Maps externo, Capacitor Geolocation |
| Persistencia local y conectividad | Capacitor Preferences y Network; localStorage para preferencias de interfaz y perfil |
| Pruebas y colaboración | Playwright, Node.js, Postman/Newman, GitHub Actions, Trello |

### Flujo de recomendaciones

1. El usuario selecciona contexto en Perfil. El cliente envía únicamente los filtros y el texto admitidos por el contrato.
2. La Edge Function valida el cuerpo y reserva cuota; genera un embedding normalizado con `gte-small` si hay contexto.
3. PostgreSQL aplica filtros estructurados mediante `buscar_lugares_v2` y compara los candidatos con los embeddings de los lugares mediante similitud coseno.
4. El ranking V2 combina afinidad semántica con coincidencia textual cuando corresponde y genera razones verificables. Sin vector válido, no inventa una puntuación.
5. Plan usa un máximo de tres resultados visibles. Solicita hasta 50 candidatos a la búsqueda híbrida y, si se autoriza GPS, los reordena localmente (70 % afinidad, 30 % proximidad, distancia Haversine) sin repetir la consulta; activar o quitar la ubicación no consume cuota adicional.
6. Si la búsqueda híbrida falla o agota su cuota, el cliente intenta mostrar resultados del catálogo V2, sin presentarlos como coincidencias vectoriales.

Los embeddings de los lugares se mantienen mediante cola, revisión por registro, trabajos con token de un solo uso y publicación atómica. El cron y el worker deben estar activos para mantenerlos actualizados.

Referencias: [búsqueda híbrida](docs/BUSQUEDA_HIBRIDA.md), [pipeline de embeddings](docs/PIPELINE_EMBEDDINGS.md) y [sincronización](docs/SINCRONIZACION_EMBEDDINGS.md).

### Persistencia offline

La caché de catálogo y fichas tiene vigencia de hasta 24 horas; ante pérdida de red puede mostrar datos previos identificados como tales. Las imágenes no tienen garantía de estar disponibles sin conexión. La cola permite guardar hasta 10 solicitudes de plan, con un máximo de cinco intentos y caducidad de 24 horas. Al recuperar conexión, se reenvían los filtros estructurados y se recuperan recomendaciones actuales. No se guarda GPS ni texto libre en la cola; no se garantiza ejecución remota exactamente una vez ni se crea historial de usuarios en el servidor.

Consulta el [contrato de sincronización offline](docs/CONTRATO_SINCRONIZACION_OFFLINE.md).

## Estructura del repositorio

| Ruta | Propósito |
| --- | --- |
| `src/app/pages/` | Inicio, Perfil, Plan, Mapa, ficha y pantalla técnica de pruebas |
| `src/app/components/` | Componentes reutilizables, mapa y navegación |
| `src/app/services/` | Catálogo, geolocalización, ranking, persistencia y transporte |
| `supabase/migrations/` | Evolución SQL del backend |
| `supabase/functions/` | Edge Functions de búsqueda y generación de embeddings |
| `supabase/scripts/` | Operación del catálogo, embeddings y verificaciones SQL |
| `scripts/` | Pruebas de humo, preparación nativa y generación de evidencias |
| `docs/` | MVP, arquitectura, guías, auditorías y colecciones Postman |
| `.github/workflows/` | Integración continua y compilaciones |

Rutas principales: `/explore` (Inicio), `/profile` (Perfil), `/plan` (recomendaciones), `/map` (Mapa), `/places/:placeId` (ficha) y `/test` (pruebas técnicas).

## Requisitos y ejecución local

- Git, Node.js 22 y npm (versión utilizada por CI).
- Acceso al proyecto Supabase del equipo para pruebas de integración.
- Android Studio, JDK 21 y Android SDK 36 para compilar Android; macOS con Xcode 26 para iOS.
- Docker Compose solo para el laboratorio CRUD aislado de Postman.

```bash
git clone https://github.com/Anwar-Mendez/quePlanV2.git
cd quePlanV2
npm ci
cp .env.example .env
npm run dev
```

En Windows PowerShell, sustituye `cp .env.example .env` por `Copy-Item .env.example .env`. Completa la configuración con la URL y la clave publicable de Supabase:

```dotenv
VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=TU_CLAVE_PUBLICABLE
```

La clave publicable está destinada al cliente; las claves privadas, `service_role`, JWT de usuarios y contraseñas nunca deben incorporarse a variables VITE ni al APK. No subir archivos de secretos a Git.

`.env.example` trae placeholders: completa la URL y la clave de tu propio proyecto. Las pruebas que consultan datos reales (catálogo, Postman, manual y smoke híbrido) deben apuntar a un proyecto QA, no al compartido de la app; `.env.qa.example` documenta esas variables. Para Newman local, copia ese archivo a `.env.qa`, expórtalo con `set -a; . ./.env.qa; set +a` y sigue el comando de `docs/postman/README.md`, que reenvía ambas variables con `--env-var`.

```bash
npm run typecheck
npm run build
npm run preview -- --host 127.0.0.1
```

Vite imprime la URL de desarrollo. El GPS web requiere HTTPS o localhost. El script de desarrollo escucha en la red local; para limitarlo a la máquina, usa `npm run dev -- --host 127.0.0.1`.

### Pruebas web desde otro dispositivo (LAN)

Si abres la URL de red que imprime Vite desde un teléfono conectado a la misma Wi-Fi, la búsqueda híbrida requiere autorizar el origen exacto del navegador. Por ejemplo, si Vite muestra `http://192.168.1.50:5173/`, el origen es `http://192.168.1.50:5173` (IP y puerto ilustrativos; utiliza los reales que imprime Vite). No basta con que el catálogo REST cargue.

1. En el proyecto Supabase de desarrollo o QA que corresponda a `VITE_SUPABASE_URL`, el operador autorizado añade ese origen a la variable de entorno de Edge Functions `ALLOWED_ORIGINS` (lista separada por comas). Conservar las entradas existentes, si las hay. Usar exactamente esquema, host y puerto, sin ruta ni barra final. Si la IP o el puerto cambian, actualizar la entrada.
2. Comprobar que la función `buscar-lugares-hibrido` desplegada utiliza la configuración actualizada. En el navegador del teléfono, abrir `/test` y ejecutar la búsqueda híbrida. En herramientas de red verificar que `OPTIONS` incluye `Access-Control-Allow-Origin` con el origen exacto, que permite `POST` y las cabeceras `apikey` y `content-type`, y que el `POST` devuelve una respuesta HTTP accesible (200 para una búsqueda válida con cuota disponible; 429 con `Retry-After` si se agota). Un bloqueo de CORS se ve como fallo de transporte y puede agotar los reintentos de la cola de planes; no es una negativa de cuota.
3. Retirar únicamente el origen temporal al terminar, preservando los demás. No usar `*`, patrones amplios ni claves de servicio en el cliente. No agregar IP de desarrollo al entorno productivo sin autorización.

Si no se dispone de un operador autorizado, usar el navegador en la propia computadora en `http://localhost:5173` o `http://127.0.0.1:5173`, o una compilación nativa de Capacitor con el origen predeterminado permitido. Para GPS en el navegador móvil, HTTP sobre una IP LAN no es un contexto seguro: utilizar HTTPS con certificado confiable y autorizar también su origen exacto, o probar GPS en la app nativa. Más detalles en [búsqueda híbrida](docs/BUSQUEDA_HIBRIDA.md).

## API y base de datos

La app consume HTTPS con la cabecera `apikey` de clave publicable. Las peticiones JSON incluyen `Content-Type: application/json`.

| Método y ruta | Uso |
| --- | --- |
| GET `/rest/v1/lugares` | Catálogo y detalle por UUID, con relaciones autorizadas |
| POST `/rest/v1/rpc/buscar_lugares_v2` | Filtros convencionales, sin inferencia |
| POST `/functions/v1/buscar-lugares-hibrido` | Recomendaciones semánticas |
| GET `/storage/v1/object/public/imagenes-lugares/...` | Imágenes públicas |
| POST `/functions/v1/generar-embedding-lugar` | Worker interno, no invocar desde el cliente |

Ejemplo de cuerpo para búsqueda híbrida:

```json
{
  "audience": "residente",
  "company": "pareja",
  "intention": "comer-conversar",
  "minBudget": 150,
  "maxBudget": 400,
  "query": "cafetería tranquila",
  "limit": 3,
  "rankingVersion": 2
}
```

Respuesta: `modo` (hibrido/catalogo/vacio), `motivo_fallback`, `version_ranking` y `resultados` con datos, similitud, score y razones. El contrato admite hasta 300 caracteres de texto y 4096 bytes de cuerpo. La cuota actual es 6 solicitudes por minuto y 60 por día UTC por cliente (hash salado del grupo de red, sin almacenar la IP) con techo global de 30 por minuto y 500 por día UTC; todavía no es un límite por identidad. Errores relevantes: HTTP 400, 413, 429 y 503. La RPC interna híbrida y las funciones de administración están reservadas al servidor.

El catálogo productivo es de lectura para el cliente. No habilitar escrituras públicas para demostrar CRUD. El esquema base recuperado incluye las tablas de catálogo, cuentas y embeddings, y las migraciones incrementales añaden las colas internas, la cuota por cliente, el bucket y las políticas que ocultan las relaciones e imágenes de lugares inactivos. La carga del catálogo, la creación del bucket y la programación del cron requieren sus pasos operativos. Reserva `db reset` para entornos desechables. Antes de desplegar, contrasta el historial, las políticas, las extensiones y las funciones desplegadas: el repositorio incluye migraciones hasta `20261219121000`. Las migraciones `20261219120000` (compensación de cuota) y `20261219121000` (reintentos transitorios) son requisito previo de las Edge Functions de este PR: aplica ambas antes de desplegar `buscar-lugares-hibrido` y `generar-embedding-lugar`, y verifica el resultado con `supabase migration list` y los scripts de `supabase/scripts/`.

## Pruebas y evidencias

### Pruebas web y backend

```bash
npm ci
npm run typecheck
npm run build
node scripts/backend-smoke.mjs
node scripts/ranking-smoke.mjs
node --test scripts/offline-plan-smoke.mjs
```

Para las pruebas de interfaz, instala Playwright y Chromium según el workflow:

```bash
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
npm run test:browser
```

El comando compila en un directorio temporal con una URL de prueba y levanta Preview en `127.0.0.1:4173`. Deja las capturas en `artifacts/`. Para los smokes contra el catálogo real, compila con la configuración de Supabase y levanta Preview con `npm run preview -- --host 127.0.0.1 --port 4173`.

`scripts/catalog-smoke.mjs` y `scripts/hybrid-smoke.mjs` requieren configuración y acceso a Supabase. El smoke híbrido consume cuota real: ejecutar de forma controlada, preferentemente en un proyecto aislado. La transpilación de Edge Functions no sustituye las pruebas HTTP ni de permisos SQL.

### Postman y CRUD de laboratorio

Importar la colección y el entorno de [docs/postman](docs/postman/README.md). Incluye pruebas de catálogo, ficha, RPC, recomendación, errores y permisos. Para Newman se requiere Node 22 y configuración publicable, siguiendo la guía. Para el CRUD autorizado, ejecutar `bash docs/postman/run-crud-qa.sh` con Docker Compose; usa PostgreSQL/PostgREST desechables en loopback, no el catálogo productivo.

### Integración continua

| Workflow | Evidencia |
| --- | --- |
| [Catálogo web](.github/workflows/catalog-ci.yml) | TypeScript, build, Playwright, ranking, GPS simulado, offline, pruebas de configuración nativa y smokes simulados; smoke híbrido real solo por `workflow_dispatch` con secretos |
| [Android](.github/workflows/android-catalog-ci.yml) | Compilación debug, verificación del manifiesto fusionado y APK como artefacto |
| [iOS](.github/workflows/ios-catalog-ci.yml) | Compilación para simulador sin firma en cambios nativos, dependencias o GPS |
| [Postman](.github/workflows/postman-rest-ci.yml) | Newman REST solo manual (secretos de QA) y CRUD aislado |

Consultar [Actions](https://github.com/Anwar-Mendez/quePlanV2/actions) y los checks del PR correspondiente. Un workflow existente no acredita automáticamente una ejecución exitosa ni una prueba en teléfono físico. Las pruebas que usan el Supabase real y el smoke híbrido solo se ejecutan por `workflow_dispatch` con secretos de QA: en PRs y push no se consulta el catálogo compartido, así que un cambio de datos no bloquea una rama.

## Android e iOS

### Android

```bash
npm run android:init    # primera vez
npm run android:open    # Android Studio
npm run android:sync    # cambios posteriores
```

Desde `android/`, ejecutar `./gradlew assembleDebug` (Windows: `gradlew.bat assembleDebug`). APK debug: `android/app/build/outputs/apk/debug/app-debug.apk`. Para release firmado, seguir [compilación y firma](docs/APK_RELEASE_ANDROID.md); no subir el keystore ni sus contraseñas. Consultar [Android](docs/CAPACITOR_ANDROID.md), [prueba en teléfono](docs/GUIA_PRUEBA_ANDROID_FISICO.md) y [APK/AAB y OTA](docs/AAB_Y_ACTUALIZACIONES_OTA.md).

### iOS

```bash
npm run ios:init
npm run ios:open
npm run ios:sync
```

Usar `ios:init` únicamente si la plataforma no existe; en otro caso, sincronizar. Se requiere macOS/Xcode para compilar. La compilación de simulador de CI no es una IPA firmada ni acredita funcionamiento en un iPhone físico. Ver [guía iOS](docs/CAPACITOR_IOS.md).

## Seguridad, privacidad y estado de entrega

El MVP no exige iniciar sesión. Se usan RLS, roles de mínimo privilegio para el cliente, validación de entradas, cuota por cliente con techo global, CORS cerrado a orígenes conocidos y tokens de trabajos con caducidad. La ubicación se solicita por acción explícita; el ranking de distancia se calcula en el dispositivo. El centrado por GPS puede comunicar la zona aproximada mediante teselas a OpenStreetMap. El texto libre del Perfil se almacena localmente en la versión integrada y se envía a la Edge Function para inferencia; evitar información personal.

La [auditoría estática del 1 de diciembre](docs/auditorias/2026-12-01/REPORT.md) reportó cero vulnerabilidades confirmadas con su criterio probatorio y seis riesgos pendientes de validar. No equivale a certificación de seguridad. El cierre requiere validar permisos efectivos, retirada del catálogo, cuotas, worker, privacidad GPS y configuración del APK, además de pruebas de regresión y revisión independiente. Ver [riesgos pendientes](docs/auditorias/2026-12-01/NEEDS-VALIDATION.md), [remediación de los hallazgos](docs/auditorias/2026-12-01/REMEDIACION.md), [auditoría anterior](docs/auditoria.md) y [seguridad móvil](docs/SEGURIDAD_MOVIL.md) como antecedentes.

**Entregable de fase 3:** integración de servicios, API REST y persistencia. **Fase 4:** optimización, seguridad, validación y entrega final. El tag académico `v0.8.0-avance3` debe apuntar al commit aprobado de `main` una vez cumplidos los criterios de cierre y QA; no confundirlo con la versión npm `0.1.0` o la versión nativa del APK. Este README no publica ni certifica ese tag.

## Documentación del proyecto

- [MVP formal](docs/MVP_QUEPLAN.md) y [catálogo Supabase](docs/CATALOGO_SUPABASE.md).
- [Lote 1](docs/CATALOGO_LOTE_1.md), [lote 2](docs/CATALOGO_LOTE_2.md), [lote 3](docs/CATALOGO_LOTE_3.md) y [lote 4](docs/CATALOGO_LOTE_4.md).
- [Geolocalización](docs/PLUGIN_NATIVO_GEOLOCATION.md) y [validación mapa/ficha](docs/VALIDACION_MAPA_FICHA.md).
- [Manual de usuario](docs/manual-usuario/README.md) y [sección 5 de la memoria](docs/manual-usuario/seccion-5.md).
- [Figma del proyecto](https://www.figma.com/design/b4VVrQDqhQn1QNu2IM7cPf).
- [Tablero Trello — fases 3 y 4](https://trello.com/b/TA3J3WFu).

## Colaboración y control de versiones

Adoptamos **GitHub Flow**: `main` es la rama estable, cada tarea se desarrolla en una rama temporal y se integra mediante Pull Request revisado por otro integrante, con los checks requeridos en verde. Usamos **Create a merge commit** para conservar los commits individuales. Las tareas se documentan en Trello y se vinculan al PR.

**Ramas** — formato `tipo/descripcion-corta`, siempre en minúsculas y con guiones:

| Prefijo | Uso | Ejemplo |
| --- | --- | --- |
| `feature/` | Implementar nuevas funciones o pantallas | `feature/mapa-interactivo` |
| `fix/` | Corregir errores | `fix/error-navegacion` |
| `docs/` | Crear o actualizar documentación | `docs/convencion-github-flow` |
| `chore/` | Configurar y mantener herramientas o dependencias | `chore/configurar-capacitor` |

**Commits** — formato `tipo(alcance): descripcion`; el alcance indica el módulo y puede omitirse:

| Tipo | Uso | Ejemplo |
| --- | --- | --- |
| `feat` | Nueva funcionalidad | `feat(mapa): agregar marcadores` |
| `fix` | Corregir errores | `fix(catalogo): ajustar filtros` |
| `docs` | Documentación | `docs: actualizar guia de colaboracion` |
| `refactor` | Reorganizar código sin cambiar comportamiento | `refactor(catalogo): separar consultas` |
| `test` | Añadir o corregir pruebas | `test(filtros): cubrir resultado vacio` |
| `chore` | Mantenimiento o dependencias | `chore: actualizar dependencias` |
| `ci` | Workflows y pruebas automáticas | `ci: verificar compilacion` |

Los prefijos se escriben en inglés y las descripciones en español. Como guía de alcances: `ui` (interfaz), `navegacion` (rutas), `catalogo` (lugares y filtros), `recomendaciones` (sugerencias), `mapa` (mapas), `plataforma` (Ionic, Capacitor, Android/iOS).

**Ejemplo para comenzar una tarea**:

```bash
git status
git switch main
git pull --ff-only origin main
git switch -c fix/mapa-centrado-cancun
# Realizar la modificación y verificarla
git add src/app/pages/map
git commit -m "fix(mapa): corregir centrado inicial en Cancun"
git push -u origin fix/mapa-centrado-cancun
```

Después se crea un Pull Request de esa rama hacia `main`, se adjuntan evidencias, otro integrante lo revisa y, con las verificaciones requeridas aprobadas, se fusiona. **La guía completa (pasos, revisión, merge y limpieza) está en [CONTRIBUTING.md](CONTRIBUTING.md).**


Las verificaciones exigidas dependen del cambio y de los triggers de CI. No fusionar sin revisión de otro integrante y checks aplicables aprobados. La [guía de contribución](CONTRIBUTING.md) es la referencia de colaboración. El [plan original de commits](docs/PLAN_DE_COMMITS.md) se conserva como referencia histórica, no como instrucciones para reinicializar el repositorio.
