# Preparación de Capacitor 8 para Android — QuéPlan!

Este documento describe la configuración reproducible de la plataforma Android
del prototipo Ionic React a partir de la rama `main`.

## Compatibilidad

- Node.js **22 o superior** y npm.
- `@capacitor/cli`, `@capacitor/core` y `@capacitor/android`: **8.6.3**, fijados en `package.json` y `package-lock.json`.
- Android Studio **2025.2.1 o superior**, SDK de Android con API 36,
  herramientas de compilación 36.0.0 y JDK 21 (incluido con Android Studio).
- ID del paquete: `com.queplan.app`; carpeta de archivos web: `dist/`.

Fuentes oficiales: https://capacitorjs.com/docs/getting-started/environment-setup
y https://capacitorjs.com/docs/android

## Primera preparación (clonar el proyecto)

```bash
git switch main
npm ci
npm run android:init
npm run android:open
```

`android:init` realiza el build web, ejecuta `cap add android`, sincroniza
Capacitor con los plugins y revisa permisos nativos mediante
`scripts/configure-android-location.mjs`, que también fuerza
`android:usesCleartextTraffic="false"` aunque el manifiesto ya tuviera otro valor
y falla si no encuentra `<application>`. Ejecutarlo **solo una vez** en
cada copia de trabajo; `cap add android` falla si `android/` ya existe.

La carpeta nativa `android/` **se genera localmente** con el CLI oficial
Capacitor, por lo que no se incluye como código fuente inicial en esta rama.
Es necesario realizar este paso después de clonar. El workflow
`.github/workflows/android-catalog-ci.yml` efectúa el mismo proceso
sobre un entorno limpio para verificar que puede reproducirse.

## Cambios posteriores

Después de cambiar el código web, instalar plugins o modificar el manifiesto:

```bash
npm run android:sync
```

Para compilar desde Android Studio, usa **Build > Make Project** o crea un
APK de depuración. En Linux/macOS también puedes ejecutar:

```bash
cd android
./gradlew assembleDebug
```

En Windows usa `gradlew.bat assembleDebug`.

Si la compilación finaliza correctamente, el APK debug se encuentra en
`android/app/build/outputs/apk/debug/app-debug.apk`.

Para un APK release firmado, el AAB y la verificación de firma/SHA-256, consulta
[APK release firmado](APK_RELEASE_ANDROID.md). El comando
`npm run android:release:prepare` sincroniza la app y aplica la configuración de
firma desde `android/keystore.properties` (ignorado por Git).

## Permisos nativos

El script de sincronización conserva el permiso
`android.permission.INTERNET` de la plantilla de Android, y agrega, cuando
faltan:

- `android.permission.ACCESS_NETWORK_STATE` (también lo declara el plugin Network)
- `android.permission.ACCESS_COARSE_LOCATION`
- `android.permission.ACCESS_FINE_LOCATION`

Además declara `android:usesCleartextTraffic="false"` para bloquear HTTP. La
ubicación es opcional y se solicita al usuario durante la ejecución.
Si la persona rechaza el permiso, la app debe permitir explorar el catálogo
sin GPS. Consulta `docs/PLUGIN_NATIVO_GEOLOCATION.md` para la prueba funcional.

## Verificaciones y evidencias

1. Ejecutar `npm ci`, `npm run typecheck` y `npm run build`.
2. Ejecutar `npm run android:init` en una copia limpia (o
   `npm run android:sync` si ya existe la plataforma).
3. Verificar `android/app/src/main/AndroidManifest.xml` y que Android Studio
   detecte el proyecto y permita sincronizar Gradle.
4. Compilar un APK debug; conservar el log y artefacto generado.
5. Probar permisos concedidos, denegados y ubicación desactivada en un
   dispositivo o emulador; esta prueba no es sustituida por la compilación.

El workflow **Android - catalogo ANDY** compila y publica el APK debug
como artefacto de GitHub Actions. Este documento no constituye evidencia de
ejecución en un dispositivo: la prueba real debe registrarse por separado.

## Problemas comunes

- **SDK inexistente:** abre Android Studio > SDK Manager e instala Android 36.
- **Java incompatible:** configura el JDK 21 integrado en Android Studio.
- **No aparecen los plugins:** ejecuta `npm run android:sync`.
- **No se encuentra la carpeta `android/`:** ejecuta `npm run android:init`
  desde la raíz, después de `npm ci`.
- **Variables de Supabase:** configura `VITE_SUPABASE_URL` y
  `VITE_SUPABASE_PUBLISHABLE_KEY` según `.env.example`. No versionar
  secretos ni claves de servicio.
