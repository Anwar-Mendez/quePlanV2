# Revisión de seguridad móvil, permisos y almacenamiento

Fecha: 1 de diciembre de 2026; actualizado el 18 de diciembre de 2026. Rama local: `chore/actividades-pendientes-e4`.
Alcance: app Ionic/Capacitor, servicios de red, geolocalización, caché, cola
offline y configuración nativa Android/iOS. No se revisó el backend de Supabase
salvo su contrato público ya documentado.

## Resumen

| Hallazgo | Estado | Corrección |
| --- | --- | --- |
| `@capacitor/core` y `@capacitor/cli` 8.6.3 convivían con Android/iOS 8.5.3; el CLI advertía incompatibilidad. | Corregido | Core, Android, iOS y CLI quedaron en `8.6.3`; los plugins mantienen sus versiones compatibles: geolocation `^8.2.4` (bloqueada 8.2.6 en el lockfile), network 8.0.1, preferences 8.0.1 y app 8.1.2. |
| El proyecto iOS no incluía `CapacitorNetwork` ni `CapacitorPreferences` en Swift Package Manager. | Corregido | `npx cap sync ios` actualizó `Package.swift`; la caché y la cola offline ya usan los plugins nativos en iOS. |
| `tar@7.5.24` (dependencia de `@capacitor/cli`) tenía una vulnerabilidad alta. | Corregido | El `overrides` de `package.json` fija `tar@8.1.2`; `npm audit` reporta 0 vulnerabilidades. |
| El mapa registraba el objeto de error crudo de la petición. | Corregido | Solo se registra el mensaje controlado del error. |
| `PlacesService.searchPlaces` no validaba configuración ni la forma de la respuesta. | Corregido | Exige URL/clave, valida el arreglo y descarta filas inválidas. |
| El manifiesto Android no declaraba explícitamente el bloqueo de tráfico en claro. | Corregido | `configure-android-location.mjs` añade `android:usesCleartextTraffic="false"` y verifica permisos. |
| Credenciales, coordenadas del usuario o texto libre persistidos. | Sin hallazgos | Se verificó que no se guardan ni se envían. |

## Permisos nativos

| Permiso | Origen | Uso |
| --- | --- | --- |
| `android.permission.INTERNET` | Plantilla Capacitor | Catálogo, Supabase, teselas y Edge Functions por HTTPS. |
| `android.permission.ACCESS_NETWORK_STATE` | Plugin `@capacitor/network`; el script también lo declara | Detectar reconexión para reenviar la cola offline. Es un permiso normal, no peligroso. |
| `android.permission.ACCESS_COARSE_LOCATION` | `scripts/configure-android-location.mjs` | Ubicación aproximada opcional. |
| `android.permission.ACCESS_FINE_LOCATION` | `scripts/configure-android-location.mjs` | Ubicación precisa solo si el usuario la concede. |

No se declaran ubicación en segundo plano, cámara, micrófono, contactos ni
almacenamiento externo. La ubicación se solicita únicamente tras una acción
explícita (**Ver mi ubicación** o **Usar mi ubicación (GPS)**); no hay
`watchPosition` ni seguimiento continuo.

## HTTPS y red

- Supabase se consume con `VITE_SUPABASE_URL`, que en `.env.example` es
  `https://…supabase.co`. Las teselas usan `https://tile.openstreetmap.org` y las
  indicaciones usan `https://www.google.com/maps/dir/`.
- Solo se usa la clave publicable de Supabase. No hay `service_role` ni secretos
  en el cliente.
- `android:usesCleartextTraffic="false"` bloquea HTTP explícitamente; Android 9+
  ya lo bloquea por defecto con `targetSdk 36`.
- No se envían coordenadas del dispositivo al catálogo ni a la búsqueda híbrida.
  La zona del mapa se elige manualmente y los filtros no incluyen latitud/longitud.
- Las teselas se piden a OpenStreetMap para la zona visible del mapa. Al pulsar
  «Ver mi ubicación», el mapa se centra en el GPS y esas peticiones pueden revelar
  al proveedor la zona aproximada y la IP del dispositivo; la pantalla muestra un
  aviso cuando hay ubicación activa. Google Maps solo recibe el destino cuando se
  abre «Cómo llegar en Google Maps».

## Almacenamiento local

| Clave | Mecanismo | Contenido | Sensibilidad |
| --- | --- | --- | --- |
| `queplan-plan-preferences-v2` | `localStorage` | Categoría, intención, compañía, público, presupuesto y texto libre de Perfil. | Preferencias; el texto lo escribe el usuario. |
| `queplan-theme` | `localStorage` | `light` o `dark`. | Ninguna. |
| `queplan.offline.catalog.v1` | `@capacitor/preferences` | Hasta 10 respuestas públicas del catálogo, TTL 24 h. Incluye coordenadas de lugares (dato público del negocio), no del usuario. | Baja. |
| `queplan.offline.places.v1` | `@capacitor/preferences` | Hasta 50 fichas públicas, TTL 24 h. | Baja. |
| `queplan.offline-plans.v1` | `@capacitor/preferences` | Solicitudes, resultados y evidencia de descarte de planes, TTL 24 h. | Filtros estructurados; sin texto libre ni GPS. |

Comprobaciones realizadas:

- `getDeviceLocation` devuelve latitud, longitud y precisión en memoria; no llama
  a `Preferences`, `localStorage` ni a un endpoint con esas coordenadas.
- La cola offline usa `normalizePlan`, que solo acepta `audience`, `company`,
  `intention`, `category`, `minBudget` y `maxBudget`; rechaza cualquier otra
  propiedad, incluido `query`.
- La caché valida cada entrada con `isCatalogList`/`isRemotePlaceDetail`, descarta
  JSON corrupto y limita la antigüedad y el número de filas.
- No hay tokens, contraseñas, cookies de sesión ni claves privadas en el
  almacenamiento local.
- Los errores de geolocalización se traducen a mensajes fijos; no se registran
  coordenadas ni objetos del plugin.

## Cola offline y manejo de errores

- La cola guarda como máximo 10 solicitudes, con 5 intentos, backoff exponencial y
  vencimiento de 24 h. Un fallo de red o de cuota se reintenta; un error no
  reintentable queda como `failed` y se puede descartar. Si la cola está llena, la
  nueva solicitud se rechaza sin expulsar fallidas automáticamente: se libera un cupo
  con un descarte explícito o al vencer el TTL. La coordinación entre pestañas usa
  Web Locks o un lease con vencimiento en IndexedDB.
- Cada envío usa `AbortSignal` con timeout de 60 s. Al reconectar, `Network`
  despierta la cola; si el almacenamiento falla, se avisa y se reintenta.
- La caché de catálogo/fichas solo se usa ante un `TypeError` de red; un error
  HTTP no se disfraza de dato guardado.
- La app no promete ejecución exactamente una vez: si se pierde la respuesta
  después de que el servidor procesó el POST, un reintento puede consumir cuota
  otra vez. Es una limitación del contrato actual, no un fallo de seguridad.

## Riesgos residuales

- `@capacitor/preferences` usa SharedPreferences/UserDefaults sin cifrado. Es
  aceptable para preferencias y catálogo público, pero **no** debe usarse para
  credenciales; si se agregan cuentas, hace falta un almacén seguro.
- Android mantiene `android:allowBackup="true"` en la plantilla. Con los datos
  actuales el respaldo no contiene secretos; si se añaden datos personales,
  conviene desactivarlo o excluir esas claves.
- La búsqueda híbrida tiene cuota por cliente (6/minuto y 60/día por hash salado del
  grupo de red) con techo global (30/minuto y 500/día). El endpoint es público y no
  hay identidad de usuario: un tercero con muchas direcciones puede consumir el techo
  global. Requiere protección adicional para producción.
- OpenStreetMap recibe las peticiones de teselas de la zona visible y puede inferir
  la zona aproximada del usuario al centrar por GPS; la app lo avisa en el mapa.
  Google Maps solo recibe el destino al abrir las indicaciones.
- No hay autenticación ni historial de usuario en el servidor.

## Verificación ejecutada

```bash
npm ci
npm audit                 # 0 vulnerabilidades
npm run typecheck
npm run build
node scripts/geolocation-smoke.mjs
node --test scripts/place-detail-smoke.mjs
```

Las pruebas de navegador requieren Playwright y Chromium instalados aparte.
Resultado local del 1 de diciembre de 2026:

- `npm ci` instaló 197 paquetes; `npm audit` reportó 0 vulnerabilidades.
- `npm run typecheck` y `npm run build` terminaron correctamente.
- `geolocation-smoke.mjs`: 12 escenarios (web y Android simulado) correctos.
- `place-detail-smoke.mjs`: 5/5; `home-smoke.mjs`: 10/10; `plan-smoke.mjs`:
  7/7; `profile-smoke.mjs`: 6/6.
- `offline-plan-smoke.mjs`, `offline-plan-ui-smoke.mjs`, `ranking-smoke.mjs`,
  `hybrid-transport-smoke.mjs`, `backend-smoke.mjs` y `catalog-smoke.mjs`
  terminaron correctamente.

La prueba real de instalación y permisos en el teléfono queda pendiente y se
describe en [GUIA_PRUEBA_ANDROID_FISICO.md](GUIA_PRUEBA_ANDROID_FISICO.md).
