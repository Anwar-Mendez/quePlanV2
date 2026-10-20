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

src/app/
├── tabs/
│   └── tabs.page
├── pages/
│   ├── home/
│   ├── place-detail/
│   ├── map/
│   ├── saved/
│   └── profile/
├── components/
│   ├── location-selector/
│   ├── place-card/
│   ├── filter-chips/
│   ├── rating-display/
│   ├── photo-uploader/
│   └── review-card/
└── services/
    ├── geolocation.service
    ├── camera.service
    └── favorites.service


- `src/main.tsx`: punto de entrada
- `src/App.tsx`: componente raíz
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
