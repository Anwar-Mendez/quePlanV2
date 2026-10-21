# QuéPlan! — aplicación híbrida de recomendaciones locales

QuéPlan! es un proyecto académico de aplicación móvil híbrida para descubrir lugares de interés cercanos, como cafeterías, restaurantes y otros espacios locales. Utiliza **Ionic React, TypeScript, Vite y Capacitor**.

> **Estado de las ramas (20 de octubre de 2026):** `main` conserva la base de interfaz y navegación integrada. La funcionalidad de catálogo y filtros con Supabase, junto con los avances nativos Android/iOS, está en la rama `catalogo-filtros-supabase2` y su [Pull Request #2](https://github.com/ANDY-TONDERSON/quePlan/pull/2), **todavía sin fusionar**. No debe presentarse como funcionalidad integrada en `main`.

## Requisitos y ejecución local

- Node.js LTS y npm; Git; editor como VS Code (opcional).
- Clonar el repositorio y ejecutar:

```bash
npm ci
npm run dev
```

Vite mostrará la dirección local. Validar la aplicación:

```bash
npm run typecheck
npm run build
```

Las configuraciones nativas y workflows de Android/iOS deben consultarse en la rama donde se estén desarrollando; no se garantiza que estén disponibles en `main` hasta su integración.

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

## Diseño

[Figma del proyecto](https://www.figma.com/design/b4VVrQDqhQn1QNu2IM7cPf).

## Historial inicial

Diseño: https://www.figma.com/design/b4VVrQDqhQn1QNu2IM7cPf

Próximo paso: configurar la identidad visual (tokens de color y tipografía) de QuePlan! en un segundo commit.

El proyecto comenzó como un prototipo incremental de bienvenida, con commits sucesivos para registrar las aportaciones reales. Consulta [el plan original de commits](docs/PLAN_DE_COMMITS.md) como referencia histórica, no como instrucciones para reinicializar este repositorio existente. No se reescribe la autoría ni se renombran las ramas históricas.

## Entorno Android (Capacitor 8)

El entorno Android se genera de forma reproducible desde las dependencias del
repositorio. Consulta [la guía de Capacitor y Android](docs/CAPACITOR_ANDROID.md).

```bash
npm ci
npm run android:init   # primera vez: crea android/ y sincroniza plugins
npm run android:open   # abre Android Studio
```

Tras cambios en Ionic o plugins, utiliza `npm run android:sync`.
La compilación de APK debug también se verifica en el workflow de GitHub Actions.

## Entorno iOS (Capacitor 8)

La misma app Ionic puede compilarse para iOS. En una Mac con Xcode 26+:

```bash
npm ci
npm run ios:init     # primera vez: genera ios/ y prepara permisos
npm run ios:open
```

Después de cambios en plugins o código web, usa `npm run ios:sync`.
Consulta [configuración y pruebas iOS](docs/CAPACITOR_IOS.md). GitHub Actions
compila la app para el simulador en macOS sin certificados de firma;
no genera IPA para instalar en un iPhone físico.
