# Funcionalidad nativa: Geolocation — QuéPlan!

## Propósito
La actividad académica exige al menos una funcionalidad del dispositivo. QuéPlan!
usa `@capacitor/geolocation` para obtener una posición **puntual y opcional**,
solo cuando el usuario pulsa «Usar mi ubicación (GPS)».

## Implementación
- `src/app/services/geolocation.service.ts`: comprueba/solicita permiso de
  ubicación aproximada y llama `getCurrentPosition` con timeout.
- `src/app/pages/home/home.page.tsx`: botón, indicador, coordenadas aproximadas
  y mensaje claro si el usuario rechaza el permiso o no hay señal.
- No hacemos seguimiento continuo, no se guarda el resultado en Supabase,
  y el catálogo puede consultarse sin GPS.
- La ubicación **no** modifica todavía el orden de resultados: no se
  inventan distancias para lugares sin coordenadas.

## Android
Instala dependencias con `npm ci` después de que el lockfile del plugin
se haya actualizado, compila con `npm run build`, y sincroniza:
`npx cap sync android`.
En un proyecto Android generado con `npx cap add android`, verifica que
`AndroidManifest.xml` declare como mínimo
`android.permission.ACCESS_COARSE_LOCATION` y
`android.permission.ACCESS_FINE_LOCATION`; Capacitor Geolocation
requiere permisos nativos Android en la plataforma.

## Demostración para el profesor
1. Abrir la aplicación en un dispositivo/emulador Android.
2. Pulsar «Usar mi ubicación (GPS)», conceder permiso aproximado.
3. Comprobar coordenadas y precisión visibles.
4. Revocar permiso en Ajustes de Android y repetir: debe mostrar mensaje,
   sin cerrar la aplicación ni bloquear las consultas a Supabase.
5. Conservar capturas y la evidencia de compilación Gradle/CI.

Este procedimiento requiere una **prueba real en Android**; que npm/TypeScript
compile no prueba por sí solo que el permiso nativo funcione.

## iOS

La plataforma se genera con `npm run ios:init` (Mac/Xcode) y se sincroniza con
`npm run ios:sync`. El script añade las claves exigidas por Geolocation
en `Info.plist` (uso en primer plano y la descripción adicional requerida
por el plugin), sin activar el rastreo permanente.

La compilación automática y la lista de pruebas pendientes se documentan
en [CAPACITOR_IOS.md](CAPACITOR_IOS.md). El funcionamiento real de GPS
en iPhone/simulador debe validarse por separado.
