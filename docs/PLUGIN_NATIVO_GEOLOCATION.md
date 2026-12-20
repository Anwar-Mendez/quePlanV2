# Funcionalidad nativa: Geolocation — QuéPlan!

## Propósito
La actividad académica exige al menos una funcionalidad del dispositivo. QuéPlan!
usa `@capacitor/geolocation` para obtener una posición **puntual y opcional**,
solo cuando el usuario pulsa un control de ubicación.

## Implementación
- La pantalla `/test` se abre por URL (Mapa ya no tiene enlace a ella).
  «Usar mi ubicación (GPS)» muestra el progreso, las coordenadas aproximadas
  y la precisión, o un mensaje si se deniega el permiso o se agota el tiempo.
- En `/test` se solicita ubicación aproximada (`precise = false`); Mapa pide
  ubicación precisa (`precise = true`) para centrar la vista y Plan usa la lectura
  para ordenar candidatos en el dispositivo. En web, el navegador gestiona el
  permiso al pedir la posición. Cada intento de lectura tiene un límite de
  30 segundos; si la lectura precisa se agota por falta de señal o de tiempo,
  se hace un intento adicional de ubicación aproximada, así que los dos intentos
  suman hasta 60 segundos de lectura antes de mostrar el error. Ese límite no
  incluye el diálogo de permisos: en nativo la app espera primero la respuesta del
  usuario (`requestPermissions`) y solo después inicia el temporizador de lectura,
  por lo que si el usuario tarda en responder, el error puede aparecer más tarde
  de esos 60 segundos. Ninguno de los dos límites es un máximo para la acción
  completa.
- El catálogo funciona con o sin permiso y mantiene sus filtros disponibles.
  «Elegir zona en el mapa» permite centrar el mapa en Cancún, Playa del Carmen,
  Tulum o Chetumal. Esta elección cambia el área visible del mapa.
- Las coordenadas se muestran durante la sesión. No se guardan ni se envían
  a Supabase. Plan las usa solo en memoria para reordenar por cercanía los
  candidatos ya cargados (sin repetir la consulta híbrida); los filtros del
  catálogo no incluyen latitud ni longitud. Al centrar el mapa en el GPS se
  solicitan teselas de OpenStreetMap de la zona aproximada y la pantalla lo avisa.

## Android
Instala dependencias con `npm ci` después de que el lockfile del plugin
se haya actualizado, compila con `npm run build`, y sincroniza:
`npx cap sync android`.
En un proyecto Android generado con `npx cap add android`, verifica que
`AndroidManifest.xml` declare como mínimo
`android.permission.ACCESS_COARSE_LOCATION` y
`android.permission.ACCESS_FINE_LOCATION`; Capacitor Geolocation
requiere permisos nativos Android en la plataforma.

## Verificación

`scripts/geolocation-smoke.mjs` corre en el check `catalogo-web` y simula las
respuestas del navegador y del puente de Capacitor. Comprueba el permiso
concedido, el denegado, la espera agotada y el servicio de ubicación desactivado.
En cada caso verifica la consulta del catálogo y la selección manual de una zona.
GitHub Actions conserva las capturas de la prueba.

Queda pendiente comprobar el diálogo y la posición en un Android físico:

1. Instalar la APK del check `android-debug` del PR y abrir `/test` por URL.
2. Pulsar «Usar mi ubicación (GPS)» y conceder permiso aproximado.
   Comprobar que aparecen coordenadas y precisión.
3. Revocar el permiso desde Ajustes de Android, volver a solicitar la ubicación
   y denegarla. Comprobar que aparece el mensaje y que «Buscar lugares» sigue funcionando.
4. Pulsar «Elegir zona en el mapa», elegir otro destino y comprobar que el mapa
   se centra en la zona elegida.
5. Registrar versión de Android, resultado y capturas. Ocultar coordenadas
   personales antes de compartir una captura.

## iOS

La plataforma se genera con `npm run ios:init` (Mac/Xcode) y se sincroniza con
`npm run ios:sync`. El script añade las claves exigidas por Geolocation
en `Info.plist` (uso en primer plano y la descripción adicional requerida
por el plugin), sin activar el rastreo permanente.

La compilación automática y la lista de pruebas pendientes se documentan
en [CAPACITOR_IOS.md](CAPACITOR_IOS.md). El funcionamiento real de GPS
en iPhone/simulador debe validarse por separado.
