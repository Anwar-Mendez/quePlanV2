# APK release firmado de QuéPlan!

Fecha: 1 de diciembre de 2026. Aplicación: **QuéPlan!** (`com.queplan.app`).
Versión nativa de la plantilla Capacitor: **`versionName "1.0"`,
`versionCode 1`**. `minSdk 24` (Android 7.0), `compileSdk`/`targetSdk` 36.
La versión de `package.json` (`0.1.0`) es independiente; si quieres que el APK
use otra, cambia `versionName`/`versionCode` en `android/app/build.gradle`.

## Requisitos

- **JDK 21 completo**, con `javac`. Este equipo tiene OpenJDK 21 **JRE**
  (`openjdk 21.0.13`), pero no el compilador: Gradle falla con
  `Toolchain installation '/usr/lib/jvm/java-21-openjdk-amd64' does not provide
  the required capabilities: [JAVA_COMPILER]`. Instala `openjdk-21-jdk` o usa el
  JDK incluido con Android Studio y define `JAVA_HOME`.
- Android SDK con **Platform 36**, **Build-Tools 36.0.0** y **platform-tools**
  (`adb`, `apksigner`, `aapt2`).
- Variable `ANDROID_HOME` (o `ANDROID_SDK_ROOT`) apuntando al SDK.
- Un keystore de release y sus contraseñas, fuera de Git.

**Estado de este equipo:** el SDK Android no está instalado (`ANDROID_HOME`
vacío, `sdkmanager`/`adb` no disponibles) y falta el compilador de Java. Por eso
el APK release **no se compiló aquí**. Gradle sí configuró el proyecto y reconoció
la configuración de firma con un keystore temporal; la compilación se detuvo antes
de llegar a las tareas de Android. Los requisitos exactos que faltan son JDK 21
con `javac`, Android SDK Platform 36, Build-Tools 36.0.0 y platform-tools.
Android Studio 2025.2.1+ o los command-line tools oficiales permiten instalarlos.

## 1. Crear el keystore (una sola vez)

Guarda el archivo fuera del repositorio, por ejemplo en
`~/.android/keystores/queplan-release.jks`. `keytool` pedirá las contraseñas de
forma interactiva; no las escribas en el comando ni en el historial.

```bash
mkdir -p "$HOME/.android/keystores"
chmod 700 "$HOME/.android/keystores"
keytool -genkeypair -v \
  -keystore "$HOME/.android/keystores/queplan-release.jks" \
  -alias queplan \
  -keyalg RSA -keysize 2048 -validity 10000
chmod 600 "$HOME/.android/keystores/queplan-release.jks"
```

Respalda el `.jks` y las contraseñas en un lugar seguro. Si pierdes la clave de
subida de Google Play, puedes solicitar su restablecimiento; si pierdes la clave
de firma de la app (sin Play App Signing), no podrás actualizarla.

## 2. Configurar la firma en local

Crea `android/keystore.properties` (está en `.gitignore`) con esta forma:

```properties
storeFile=/home/TU_USUARIO/.android/keystores/queplan-release.jks
storePassword=TU_CONTRASEÑA
keyAlias=queplan
keyPassword=TU_CONTRASEÑA
```

Protégelo:

```bash
chmod 600 android/keystore.properties
git check-ignore -v android/keystore.properties   # debe imprimir una regla de .gitignore
```

No subas el `.jks`, el `.properties` ni capturas con contraseñas. El script de
release comprueba que las claves existan con valor no vacío y que el archivo
`storeFile` sea accesible; si una clave se repite, usa la última aparición como
Gradle y desescapa la ruta (`\uXXXX`, `\\`, `\:`) antes de comprobarla. Nunca
imprime el contenido de las contraseñas.

Gradle carga este archivo con `Properties.load(InputStream)`, que decodifica los
bytes como ISO-8859-1 y no como UTF-8; la preparación lee el archivo con la misma
codificación para comprobar la ruta que Gradle abrirá. Si la ruta del keystore
contiene caracteres no ASCII (por ejemplo una `ñ` en tu usuario), escríbelos con
su escape Java (`\u00F1`) en lugar del carácter literal: el archivo queda en ASCII
puro y ambos lados derivan la misma ruta, sin renombrar el keystore.

## 3. Preparar y compilar

Desde la raíz del repositorio:

```bash
cp .env.example .env          # solo claves públicas; .env está ignorado
# Editar .env ANTES de compilar: sustituir los dos placeholders por los valores
# reales del proyecto que debe usar el APK (QA o producción, nunca el compartido).
#   VITE_SUPABASE_URL=https://<tu-proyecto>.supabase.co
#   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
npm ci
npm run android:init          # primera vez: crea android/
npm run android:release:prepare
cd android
./gradlew --no-daemon clean assembleRelease
```

`android:release:prepare` valida primero el entorno con
`scripts/configure-android-release.mjs --check-env` y solo después ejecuta
`android:sync` (build web + `cap sync` + permisos). Se detiene antes de copiar assets
si el valor efectivo conserva los valores de ejemplo (`TU_PROYECTO`,
`TU_CLAVE_PUBLICABLE`): un APK compilado así apuntaría a un proyecto inexistente.
Usa `loadEnv` de Vite, con la misma prioridad de archivos y del proceso, la última
asignación y la expansión de referencias como `TU_PROJECT=qa-project` y
`VITE_SUPABASE_URL=https://${TU_PROJECT}.supabase.co`. Una variable del proceso cuenta
incluso vacía: se valida el valor que Vite empaquetaría, no el texto crudo de la línea.

Después de sincronizar, el script de firma compara `dist/queplan-build-env.json` y
`android/app/src/main/assets/public/queplan-build-env.json` con el entorno actual.
Si la URL o la clave publicable efectivas cambian después de `android:sync`, la
preparación se detiene en vez de aprobar assets anteriores. La comparación no detecta
cambios de código que conservan esos dos valores; después de cualquier cambio de
código o entorno, repite `npm run android:release:prepare` completo. No uses el script
de firma por separado para validar una sincronización anterior. Por último añade la
firma condicional a `android/app/build.gradle`.

Rutas del artefacto:

- APK firmado: `android/app/build/outputs/apk/release/app-release.apk`
- APK sin firmar (si falta `keystore.properties`):
  `android/app/build/outputs/apk/release/app-release-unsigned.apk`
- AAB firmado: `android/app/build/outputs/bundle/release/app-release.aab`

## 4. Verificar firma, versión y SHA-256

```bash
export BUILD_TOOLS="${ANDROID_HOME}/build-tools/36.0.0"
APK=android/app/build/outputs/apk/release/app-release.apk

"$BUILD_TOOLS/apksigner" verify --verbose --print-certs "$APK"
"$BUILD_TOOLS/aapt2" dump badging "$APK" | grep -E 'package:|versionCode|versionName|sdkVersion|targetSdkVersion'
sha256sum "$APK"
```

Resultado esperado:

- `apksigner verify` termina con `Verified using v2 scheme (APK Signature Scheme v2): true`.
- `package: name='com.queplan.app' versionCode='1' versionName='1.0'`.
- `minSdkVersion:'24'`, `targetSdkVersion:'36'`.
- Un SHA-256 de 64 caracteres hexadecimales.

Guarda el SHA-256 junto al commit y la fecha de compilación. Para verificar un
AAB:

```bash
AAB=android/app/build/outputs/bundle/release/app-release.aab
jarsigner -verify -verbose -certs "$AAB"
sha256sum "$AAB"
```

## 5. Instalar en el teléfono

Con un solo teléfono conectado, depuración USB aceptada y `adb devices` mostrando
el dispositivo:

```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb shell am start -W -n com.queplan.app/.MainActivity
```

Si Android responde `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, la instalación previa
está firmada con otra clave. Desinstala y vuelve a instalar:

```bash
adb uninstall com.queplan.app
adb install android/app/build/outputs/apk/release/app-release.apk
```

La instalación y las pruebas en el teléfono quedan **pendientes** de que las
ejecutes tú. Este documento no afirma que el APK se haya instalado.
