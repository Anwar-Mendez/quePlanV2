# Preparación y validación iOS — QuéPlan!

## Alcance y estado

QuéPlan! usa Ionic React y Capacitor 8.6.3 para preparar iOS sin crear una
segunda base de código. La carpeta `ios/` está versionada en el repositorio;
`android/` se genera localmente o en CI con el CLI oficial. `npm run ios:sync`
regenera `ios/App/CapApp-SPM/Package.swift` y el `config.xml` que Xcode espera
en Recursos, además de copiar la web compilada.

**Importante:** generar y compilar una app para el simulador NO prueba que abra
en un iPhone real ni que sus permisos funcionen correctamente. Tampoco se
produce un IPA instalable en teléfono, porque esa entrega requiere firma
y aprovisionamiento Apple adecuados.

## Requisitos

- macOS, Xcode 26 o superior, herramientas de línea de comandos de Xcode.
- Node.js 22 o superior; `npm ci`.
- Capacitor core, Android, iOS y CLI 8.6.3 según `package.json` y `package-lock.json`; los plugins mantienen sus versiones compatibles: `@capacitor/geolocation` con rango declarado `^8.2.4` y versión bloqueada en el lockfile 8.2.6, `@capacitor/network` 8.0.1, `@capacitor/preferences` 8.0.1 y `@capacitor/app` 8.1.2.
- iOS 15 o superior como mínimo de Capacitor 8.
- Capacitor 8 usa Swift Package Manager de forma predeterminada.

## Generar y abrir iOS (en una Mac)

```bash
git switch main
npm ci
npm run ios:init     # Solo primera vez: crea ios/ y configura permisos
npm run ios:open     # Abre el proyecto nativo en Xcode
```

Si `ios/` ya existe, usar `npm run ios:sync` en lugar de `ios:init`.

### Probar un simulador desde Xcode

1. En Xcode, elegir un dispositivo iPhone de Simulator.
2. Ejecutar la app con el botón Run o con `npx cap run ios`.
3. Comprobar apertura, navegación, catálogo, filtros y estado vacío.
4. Pulsar "Usar mi ubicación (GPS)" y verificar el permiso, la respuesta y
   el rechazo. En simuladores se pueden simular coordenadas desde Xcode.
5. Documentar versión de iOS, modelo simulado, capturas y resultados.

## Permisos Geolocation

Después de `cap sync ios`, el script
`scripts/configure-ios-location.mjs` revisa `ios/App/App/Info.plist`
y agrega las claves requeridas por `@capacitor/geolocation` cuando faltan.
También reemplaza entradas con valor vacío (`<string/>`) por la descripción de
QuéPlan!, pero conserva las descripciones no vacías que ya existan. Si una
clave aparece sin un `<string>` reconocible, el script falla en lugar de dejar
el plist inválido.

Claves requeridas:

- `NSLocationWhenInUseUsageDescription`
- `NSLocationAlwaysAndWhenInUseUsageDescription`

La segunda es una descripción exigida por el plugin; **no** habilitamos
seguimiento en segundo plano ni pedimos acceso permanente.
La ubicación solo se consulta tras acción explícita del usuario y
el catálogo sigue accesible si deniega el permiso.

Validación en una Mac:
```bash
plutil -lint ios/App/App/Info.plist
```

## Compilación automática en GitHub Actions

Archivo: `.github/workflows/ios-catalog-ci.yml`

El workflow utiliza `macos-26-intel` y Xcode, instala dependencias con `npm ci`,
sincroniza la plataforma iOS, verifica que las claves del plist tengan un valor
no vacío y ejecuta `xcodebuild` para un destino genérico de simulador sin firma.
Se dispara en PRs y pushes a `main` que cambian `ios/**`, la configuración de
Capacitor, dependencias o `src/app/services/geolocation.service.ts` (el filtro
`paths` no incluye `src/app/pages/map/map.page.tsx`: un cambio solo en el manejador
de ubicación del mapa no lanza este workflow). Si pasa, publica
`queplan-ios-simulator-app`.

El artefacto es una **.app de simulador**, NO un archivo IPA ni una
aplicación instalable en un iPhone físico. El registro de GitHub Actions
es la evidencia verificable de compilación. Las ejecuciones en repositorios
privados consumen minutos de macOS de GitHub Actions.

## Lista de revisión en Safari (prueba manual pendiente)

Para inspeccionar apariencia y navegación en un iPhone real, publicar una
versión web accesible por HTTPS y abrirla en Safari. Revisar:

- Pantalla inicial, tarjetas, búsqueda y filtros sin desbordamiento horizontal.
- Navegación y barra inferior, orientación vertical y horizontal.
- Contraste, modo oscuro, tamaños de texto y áreas seguras del notch.
- Catálogo y conexión real con Supabase (red Wi-Fi y datos móviles).
- Ubicación web: permiso concedido/denegado (requiere contexto seguro HTTPS).

**Safari web no sustituye la prueba del puente nativo de Capacitor**.
No afirmar que las pruebas anteriores ocurrieron sin registrar su ejecución.

## Criterios de cierre del objetivo multiplataforma

- Android: workflow Gradle exitoso y APK instalado en teléfono (realizado
  en el avance anterior por el equipo).
- iOS: workflow `ios-simulator-build` exitoso (consultar Actions).
- Pendiente: ejecutar en simulador o iPhone para verificar el puente nativo,
  permisos, interacción y compatibilidad visual con Safari.
- Pendiente para distribución iPhone: cuenta de desarrollo, firma y
  aprovisionamiento adecuados.

Referencias:
- https://capacitorjs.com/docs/ios
- https://capacitorjs.com/docs/getting-started/environment-setup
- https://capacitorjs.com/docs/apis/geolocation

## Verificación de fotos y posición en un iPhone

1. Sincroniza con `npm run ios:sync`, abre Xcode con `npm run ios:open` y ejecuta la app en el iPhone.
2. En Explorar, abre Cafetería 2D Sugart. Comprueba que cargan la portada y la ficha. En el inspector de red de la WebView, la foto de Sugart debe terminar en `.jpg`. Las variantes de `src/assets/ios-catalog` corresponden al catálogo WebP existente. Las altas JPEG o PNG se sirven desde Storage.
3. Abre Mapa y toca el icono **Ver mi ubicación** (esquina superior derecha del mapa). Acepta el permiso durante el uso. Comprueba el punto **Tu ubicación**, las coordenadas y la precisión aproximada en metros. Si iOS permite solo ubicación aproximada, el radio puede ser amplio. Tocar una zona manual vuelve a centrar el mapa y retira la marca personal.
4. Repite tras denegar el permiso: el catálogo y las zonas manuales deben seguir disponibles. La ubicación física requiere probar en el teléfono; el simulador sirve para verificar la interfaz con una posición proporcionada por Xcode.
