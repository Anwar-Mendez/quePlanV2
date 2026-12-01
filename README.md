# QuéPlan! — aplicación híbrida de recomendaciones locales

QuéPlan! es un proyecto académico de aplicación móvil híbrida para descubrir lugares de interés cercanos, como cafeterías, restaurantes y otros espacios locales. Utiliza **Ionic React, TypeScript, Vite y Capacitor**.

## ¿Qué es QuéPlan!?

QuéPlan! busca ayudar a **residentes y visitantes de Cancún, Quintana Roo**, a decidir qué hacer y dónde ir según sus intereses y circunstancias. En vez de limitarse a mostrar un directorio, la propuesta es conectar un catálogo verificado de lugares y experiencias con el **perfil, la compañía, la intención del plan, el presupuesto y la zona o ubicación** del usuario.

El recorrido previsto es sencillo: explorar lugares, indicar qué tipo de plan se busca, recibir alternativas relevantes y consultar la ficha de un sitio para decidir a dónde ir. La ubicación será opcional y no será necesario registrarse para pedir recomendaciones.

## MVP previsto para el cierre del semestre

El objetivo es entregar una **aplicación híbrida funcional en Android**, con un catálogo pequeño y controlado de lugares reales de Cancún. El plan contempla una carga inicial aproximada de **20 lugares** y el criterio de aceptación del documento del MVP establece **al menos 30 lugares** clasificados y consultables al momento de la entrega.

- **Catálogo y exploración:** lugares clasificados por categoría, con descripción, dirección y presupuesto aproximado; búsqueda por nombre y filtros combinables de categoría, presupuesto y zona.
- **Contexto del plan:** selección rápida de perfil (residente o visitante), compañía, intención, presupuesto y ubicación opcional, sin cuenta ni historial personal obligatorio.
- **Recomendaciones contextualizadas:** combinar filtros estructurados con similitud semántica mediante *embeddings* y **PostgreSQL + pgvector**, para mostrar hasta tres opciones y explicar brevemente por qué encajan.
- **Fichas y ubicación:** consultar información de los lugares, aceptar o rechazar el permiso de GPS sin bloquear el uso de la aplicación y abrir indicaciones en una aplicación externa de mapas.
- **Acciones rápidas:** «¿Qué plan?» para solicitar recomendaciones y «Sorpréndeme» para elegir una opción compatible con los filtros.
- **Validación:** probar flujos de búsqueda, filtros, resultados vacíos, ubicación opcional e instalación/ejecución en Android; mantener instrucciones reproducibles y evidencias en GitHub.

**Fuera del alcance obligatorio:** registro de usuarios, reseñas reales, pagos, reservas, chatbot, navegación GPS propia e itinerarios complejos. «Arma mi plan», una combinación sencilla de dos actividades, queda como mejora opcional después de estabilizar el MVP.

**Importante:** esta sección describe la **meta de entrega**, no afirma que el motor semántico ni todas las funcionalidades anteriores ya estén implementados.

## Avances presentes en `main` (20 de octubre de 2026)

- **Interfaz híbrida y navegación:** Ionic React, TypeScript y Vite; estructura responsiva, pestañas, navegación entre Inicio, Mapa y fichas de lugares, componentes reutilizables y tema claro/oscuro. Las secciones de Guardados y Perfil aún no están desarrolladas como flujos completos.
- **Prototipo visual:** Inicio y fichas presentan lugares, imágenes ilustrativas y reseñas **de demostración** definidos en `src/app/data/places.ts`. No deben confundirse con el catálogo real.
- **Integración de catálogo con Supabase:** existe `src/app/services/catalog.service.ts`, que consulta la RPC `public.buscar_lugares`, aplica filtros de perfil, categoría, compañía, intención y presupuesto, y permite búsqueda textual local sobre resultados limitados. La interfaz funcional para explorar estos datos está en la ruta **`/test`**; contempla carga, error y resultados vacíos. **La pantalla principal todavía no utiliza ese servicio.**
- **Geolocalización nativa:** `@capacitor/geolocation` implementado en `src/app/services/geolocation.service.ts` y disponible para prueba en **`/test`**. Solicita permiso después de una acción explícita, obtiene la posición puntual y maneja la denegación. No rastrea ni guarda coordenadas; **aún no ordena recomendaciones por cercanía**.
- **Mapa interactivo de prueba:** Leaflet y OpenStreetMap con destinos predefinidos de Quintana Roo, en `src/app/pages/map/`. Todavía no representa automáticamente los registros del catálogo ni la posición GPS.
- **Base de datos y automatización:** migración SQL, seed de demostración y documentación de Supabase; scripts de preparación/sincronización de Capacitor 8 para Android e iOS, más workflows de CI para pruebas web y compilaciones nativas. La existencia de los workflows no equivale a confirmar una prueba satisfactoria en dispositivos físicos.

**Pendientes para cerrar el MVP:** conectar el catálogo real con Inicio y fichas, completar y validar los registros, integrar la ubicación con la experiencia de consulta, implementar la recomendación con `pgvector` y sus explicaciones, habilitar las acciones «¿Qué plan?» y «Sorpréndeme», abrir mapas externos desde la ficha y completar pruebas funcionales y nativas.

Para ampliar la implementación actual, consulta [Catálogo y filtros con Supabase](docs/CATALOGO_SUPABASE.md), [plugin nativo de geolocalización](docs/PLUGIN_NATIVO_GEOLOCATION.md) y las guías de [Android](docs/CAPACITOR_ANDROID.md) e [iOS](docs/CAPACITOR_IOS.md).

Documentación de cierre E4:

- [Guía de prueba de mapa y GPS en un teléfono Android](docs/GUIA_PRUEBA_ANDROID_FISICO.md)
- [Revisión de seguridad móvil, permisos y almacenamiento](docs/SEGURIDAD_MOVIL.md)
- [Compilación de APK release firmado](docs/APK_RELEASE_ANDROID.md)
- [APK, AAB y actualizaciones OTA](docs/AAB_Y_ACTUALIZACIONES_OTA.md)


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

### Verificaciones de PR hacia main

Los PR hacia `main` ejecutan dos checks de GitHub Actions:

- [`catalogo-web`](.github/workflows/catalog-ci.yml) ejecuta `npm ci`, `npm run typecheck` y `npm run build`. Con Playwright verifica el catálogo, los pines, las fichas y los estados de GPS con la compilación servida por `npm run preview`. También comprueba la búsqueda híbrida. Usa Ubuntu 24.04 por compatibilidad con Playwright 1.56.1.
- [`android-debug`](.github/workflows/android-catalog-ci.yml) ejecuta `npm ci`, `npm run android:init`, comprueba los permisos del manifiesto y ejecuta `./gradlew --no-daemon assembleDebug` desde `android/`. El APK se guarda en los artefactos de la ejecución.

Puedes ver el estado con `gh pr checks <número-del-PR>` y abrir las ejecuciones desde la pestaña **Checks** del PR.

Cuando el plan de GitHub permita configurar la protección de `main`, la propuesta es exigir un PR con al menos una aprobación de otro integrante y los checks `catalogo-web` y `android-debug` de GitHub Actions. Mientras tanto, el equipo debe comprobar esa revisión y ambos resultados antes de fusionar. Los cambios se integran por PR.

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



.