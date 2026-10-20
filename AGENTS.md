# AGENTS.md

Reglas e instrucciones para agentes de IA que trabajan en este repositorio.

## Proyecto

**QuePlan!** es una app móvil híbrida para descubrir lugares cercanos (cafeterías, restaurantes, miradores, joyas ocultas).

- Stack: Ionic React 9 + React 19 + TypeScript + Vite 6 + Capacitor 8
- Estado actual: solo pantalla de bienvenida; las funcionalidades se añaden por commits incrementales (ver [docs/PLAN_DE_COMMITS.md](docs/PLAN_DE_COMMITS.md)).

## Comandos

```bash
npm install          # instalar dependencias
npm run dev          # servidor de desarrollo (Vite)
npm run typecheck    # verificar tipos
npm run build        # typecheck + build de producción (salida en dist/)
```

Antes de dar una tarea por terminada, ejecuta `npm run build`.

## Estructura

```
src/
├── main.tsx                      # punto de entrada
├── App.tsx                       # componente raíz
└── app/
    ├── tabs/
    │   └── tabs.page.tsx
    ├── pages/
    │   ├── home/
    │   ├── place-detail/
    │   ├── map/
    │   ├── saved/
    │   └── profile/
    ├── theme/
    │   └── variables.css
    ├── components/
    │   ├── location-selector/
    │   ├── place-card/
    │   ├── filter-chips/
    │   ├── rating-display/
    │   ├── photo-uploader/
    │   └── review-card/
    └── services/
        ├── geolocation.service.ts
        ├── camera.service.ts
        └── favorites.service.ts
```

Convenciones:
- Carpetas en kebab-case; cada página/componente en su carpeta (p. ej. `pages/home/home.page.tsx`, `components/place-card/place-card.tsx`).
- Los servicios son módulos TypeScript simples (`*.service.ts`), sin lógica de UI.
- No crees carpetas ni archivos vacíos por adelantado.

Carpetas opcionales, a crear dentro de `src/app/` solo cuando se necesiten: `types/` (Place, Review), `hooks/` (useGeolocation, useFavorites) y `data/` (datos de ejemplo).

## Estilos

Equipo de 5 personas: los estilos usan CSS Modules más un tema global, sin librerías nuevas.

- **Tema global** en `src/app/theme/variables.css`, importado una sola vez en `main.tsx`. Define colores de marca (`--ion-color-primary`, etc.), tipografía, espaciados (`--space-1` a `--space-6`), radios y modo oscuro. No escribas colores ni medidas fijas fuera de este archivo.
- **CSS Modules por componente**: `place-card.tsx` junto a `place-card.module.css`, importado como `styles`. Los nombres de clase quedan aislados, así que no hace falta prefijo.
- **Ionic primero**: usa sus propiedades (`color="primary"`, `fill`) y variables (`--background`, `::part()`); escribe CSS propio solo para lo que Ionic no cubra.
- **Prohibido** sin consultar: Tailwind, styled-components u otra librería de estilos.

Otros archivos:
- `capacitor.config.ts`: configuración nativa (appId `com.queplan.app`, webDir `dist`)
- `docs/`: documentación del proyecto

## Reglas

> Añade aquí tus reglas. Ejemplos de secciones útiles abajo.

### Idioma
- Responde y documenta en español.
- Código (variables, funciones, componentes) en inglés.

### Código
- TypeScript estricto; evita `any`.
- Componentes funcionales con hooks.
- Usa componentes de `@ionic/react` antes de crear UI propia.
- No añadas dependencias nuevas sin consultarlo.

### Git
- Commits pequeños y atómicos, con formato Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`).
- No hagas commit ni push sin que se pida explícitamente.

### Límites
- No modifiques `package-lock.json` a mano.
- No toques archivos fuera del alcance de la tarea.
