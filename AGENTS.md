# Repository Guidelines

## Project Overview

QuePlan! es un prototipo de app híbrida para descubrir lugares en Cancún, construido con Ionic React, React, TypeScript, Vite y Capacitor. El código está parcialmente integrado: Inicio, Plan y Detalle usan datos locales; `/test` consulta el catálogo Supabase y Mapa consulta pines desde Supabase. Perfil guarda preferencias localmente. No hay cuentas, favoritos persistentes ni recomendador vectorial implementado.

Trata `docs/MVP_QUEPLAN.md` como alcance objetivo, no como evidencia de funcionalidades entregadas. La sección de avances de `README.md` está desactualizada; confirma el comportamiento en `src/`. `docs/PLAN_DE_COMMITS.md` es una propuesta histórica, no el flujo vigente.

## Architecture & Data Flow

- `src/main.tsx` carga Ionic, el tema y React; `src/App.tsx` define el router y `AppShell`; `src/app/tabs/tabs.page.tsx` contiene Explorar, ¿Qué plan? y Mapa.
- Rutas principales: `/` redirige a `/explore`; `/places/:placeId` muestra la ficha local o, si el ID es un UUID, la remota; `TabsPage` sirve `/explore`, `/plan`, `/map`, `/profile` y `/test`. Perfil y `/test` no tienen tab ni enlace en el sidebar; `/test` se abre por URL.
- Inicio lee `src/app/data/places.ts`; Detalle resuelve primero ahí y, si el ID parece UUID, consulta Supabase. Plan usa preferencias de Perfil y opciones locales de `plan-options.ts`; “Sorpréndeme” también selecciona datos locales. No conectes Inicio o Plan al catálogo remoto por suposición.
- `/test` llama `catalog.service.ts`, que consulta la RPC `public.buscar_lugares` mediante `fetch` y limita la respuesta a 50; la búsqueda textual se aplica localmente sobre esos resultados. Mapa usa `map.service.ts` y `places.service.ts` para consultar lugares con ubicación en Supabase y dibujarlos con Leaflet/OpenStreetMap.
- `catalog-adapter.ts` traduce el DTO remoto al modelo de UI; no inventa rating, reseñas ni distancia. El detalle busca primero en `src/app/data/places.ts` y, si el ID parece UUID, consulta el lugar en Supabase; si no aparece en ninguno, muestra “Lugar no encontrado”.
- Preferencias y tema persisten en `localStorage`; el tema compartido usa `useSyncExternalStore`. GPS es una lectura puntual tras acción explícita, solo en `/test`; no persiste ni envía coordenadas.
- Los controles visibles no siempre tienen comportamiento implementado. Revisa handlers antes de ampliar o describir filtros, enlaces, favoritos, compartir, llamadas o carga de fotos como funcionales. `PhotoUploader` es UI sin servicio de cámara.

## Key Directories

- `src/app/pages/`: pantallas (`home`, `what-plan`, `map`, `my-profile`, `place-detail`, `test`).
- `src/app/components/`: componentes Ionic y UI reutilizable; CSS Modules co-localizados.
- `src/app/services/`: acceso a Supabase, `localStorage`, tema, geolocalización y recomendaciones locales.
- `src/app/data/`, `types/`, `hooks/`: datos/adaptadores, modelos y hooks compartidos.
- `src/app/theme/`: `variables.css` y la paleta V4.
- `supabase/migrations/`: cambios SQL versionados; `scripts/`: utilidades de permisos nativos y smoke test.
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

## Code Conventions & Common Patterns

- Escribe código, nombres e identificadores en inglés; UI, mensajes de error y documentación en español. TypeScript es `strict`, con `noUnusedLocals` y `noUnusedParameters`; evita `any`.
- Usa kebab-case, páginas `*.page.tsx`, servicios `*.service.ts` y componentes funcionales con hooks. Mantén `name.module.css` junto al componente. Prefiere controles y navegación de Ionic; conserva accesibilidad con labels/roles y teclado en UI personalizada.
- Mantén I/O fuera de las vistas. Los servicios existentes usan tanto funciones exportadas como una clase (`PlacesService`): sigue el patrón cercano en vez de crear una abstracción nueva. Al convertir DTOs de Supabase a modelos de UI, usa adaptadores.
- Para solicitudes cancelables usa `AbortSignal`; trata errores como `unknown` y estrecha el tipo. En UI remota separa carga, error y vacío; `/test` es el ejemplo existente más completo. No asumas que todas las pantallas ya manejan esos estados.
- La app usa estado local; no añadas Redux/Zustand u otra dependencia sin necesidad y consulta antes de agregar paquetes. No edites `package-lock.json` a mano.
- Estilos con CSS Modules y tokens existentes de `src/app/theme/variables.css`; evita colores directos, medidas fijas fuera de los tokens, estilos inline y librerías nuevas. Antes de cambiar colores, lee `src/app/theme/queplan-v4-paletas.md`; usa los tokens de espaciado/tamaño definidos y mantén light y dark (`.ion-palette-dark`) coherentes. El modo inicial es claro y no sigue automáticamente el tema del sistema.
- Para cambios de esquema, añade una migración; no reescribas migraciones históricas. Sigue `CONTRIBUTING.md` para ramas `feature/`, `fix/`, `docs/`, `chore/`, commits Conventional Commits y PR. No hagas commit ni push salvo que se solicite.

## Important Files

- `src/main.tsx`, `src/App.tsx`, `src/app/tabs/tabs.page.tsx`: arranque, shell y rutas.
- `src/app/pages/test/test.page.tsx`, `src/app/services/catalog.service.ts`: verificación manual y búsqueda remota del catálogo.
- `src/app/services/places.service.ts`, `map.service.ts`, `src/app/components/osm-map/osm-map.tsx`: lectura de lugares, detalle remoto y visualización de pines.
- `src/app/data/places.ts`, `plan-options.ts`, `catalog-adapter.ts`: datos locales y conversión al modelo de UI.
- `src/app/services/plan-preferences.service.ts`, `theme.service.ts`, `geolocation.service.ts`: persistencia y APIs del dispositivo.
- `src/app/theme/variables.css`, `src/app/theme/queplan-v4-paletas.md`: tokens y referencia visual.
- `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `capacitor.config.ts`: dependencias, scripts y configuración.
- `.env.example`: `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. `VITE_*` se expone al cliente; el catálogo necesita esas variables en runtime (el build puede terminar sin ellas). No uses ni publiques claves secretas.
- `CONTRIBUTING.md`: flujo de contribución vigente. `README.md` contiene contexto útil, pero sus avances fechados pueden estar obsoletos.

## Runtime/Tooling Preferences

- Usa Node.js 22 o superior (requisito de `@capacitor/cli`) y npm con `npm ci`. El repositorio no fija la versión de Node/npm mediante `engines`, `packageManager` ni archivo de versión.
- TypeScript no tiene alias de imports; conserva imports relativos. Vite usa su configuración mínima y genera `dist/`, también usado por Capacitor.
- No hay ESLint, Prettier ni runner de pruebas declarado. Los workflows de GitHub tienen triggers limitados; consulta `.github/workflows/` antes de asumir que un cambio ejecutará CI.

## Testing & QA

- No hay suite de unit/integration tests ni comando `npm test`, `lint` o `format`. Ejecuta `npm run typecheck` para comprobar tipos y `npm run build` para typecheck + build; el repositorio requiere `npm run build` antes de terminar una tarea.
- `/test` es una pantalla de QA manual, no una suite. Las pruebas automatizadas son `scripts/catalog-smoke.mjs` y `scripts/place-detail-smoke.mjs`; ambas requieren Playwright/Chromium instalados aparte y Preview en `127.0.0.1:4173`. `catalog-smoke.mjs` usa el catálogo Supabase real y está acoplada a nombres/datos concretos; `place-detail-smoke.mjs` simula las respuestas de Supabase y verifica la ficha remota del mapa.
- Para ejecutarlas localmente, inicia `npm run preview -- --host 127.0.0.1 --port 4173` en una terminal y luego `node scripts/catalog-smoke.mjs` o `node scripts/place-detail-smoke.mjs` en otra. Si no tienes Chromium de Playwright, define `PLAYWRIGHT_CHROMIUM_EXECUTABLE` con la ruta de Chrome/Chromium. CI instala Playwright ad hoc; no forma parte de las dependencias del proyecto.
- Los workflows son selectivos: algunos triggers apuntan a una rama heredada y el de iOS no se ejecuta en cada PR. Inspecciona el `on:` del workflow relevante. Para documentación, verifica enlaces, comandos y coherencia; reporta solo checks realmente ejecutados.
