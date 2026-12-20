import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { build } from 'vite';

const scripts = {
  androidLocation: resolve('scripts/configure-android-location.mjs'),
  androidRelease: resolve('scripts/configure-android-release.mjs'),
  iosLocation: resolve('scripts/configure-ios-location.mjs'),
};

async function workspace(t) {
  const root = await mkdtemp(join(tmpdir(), 'queplan-native-config-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

function run(script, cwd, env, { buildEnv, args = [] } = {}) {
  // Un valor `undefined` elimina la variable heredada: las pruebas no deben depender
  // de los secretos de Supabase que CI exporta en el job.
  const merged = { ...process.env, ...(env ?? {}) };
  for (const [key, value] of Object.entries(env ?? {})) {
    if (value === undefined) delete merged[key];
  }
  if (script === scripts.androidRelease && buildEnv !== false && !args.includes('--check-env')) {
    // Toda preparación parte de un build sincronizado. Las pruebas de rechazo pueden
    // sustituir la huella con `buildEnv` o omitirla con `buildEnv: false`.
    const vite = pathToFileURL(resolve('node_modules/vite/dist/node/index.js')).href;
    const configured = buildEnv === undefined ? 'null' : JSON.stringify(buildEnv);
    const stamped = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import { loadEnv } from ${JSON.stringify(vite)};
      import { mkdirSync, writeFileSync } from 'node:fs';
      import { dirname } from 'node:path';
      const env = loadEnv('production', process.cwd());
      const stamp = ${configured} ?? {
        VITE_SUPABASE_URL: env.VITE_SUPABASE_URL ?? null,
        VITE_SUPABASE_PUBLISHABLE_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY ?? null,
      };
      for (const file of ['dist/queplan-build-env.json', 'android/app/src/main/assets/public/queplan-build-env.json']) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, JSON.stringify(stamp));
      }
    `], { cwd, encoding: 'utf8', env: merged });
    assert.equal(stamped.status, 0, stamped.stderr);
  }
  return spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', env: merged });
}

// Entorno sin las variables públicas de Supabase heredadas del proceso o de CI.
const NO_SUPABASE_ENV = { VITE_SUPABASE_URL: undefined, VITE_SUPABASE_PUBLISHABLE_KEY: undefined };

const GRADLE_TEMPLATE = `apply plugin: 'com.android.application'

android {
    namespace "com.queplan.app"
    compileSdk rootProject.ext.compileSdkVersion

    defaultConfig {
        applicationId "com.queplan.app"
        minSdkVersion rootProject.ext.minSdkVersion
        targetSdkVersion rootProject.ext.targetSdkVersion
        versionCode 1
        versionName "1.0"
    }
    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }
}

apply from: 'capacitor.build.gradle'
`;

test('Android: el manifiesto existente con tráfico en claro se corrige a false', async t => {
  const root = await workspace(t);
  const manifest = join(root, 'android/app/src/main/AndroidManifest.xml');
  await mkdir(join(root, 'android/app/src/main'), { recursive: true });
  await writeFile(manifest, `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:allowBackup="true" android:usesCleartextTraffic="true">
    </application>
</manifest>
`);
  const result = run(scripts.androidLocation, root);
  assert.equal(result.status, 0, result.stderr);
  const xml = await readFile(manifest, 'utf8');
  assert.doesNotMatch(xml, /usesCleartextTraffic="true"/);
  assert.match(xml, /android:usesCleartextTraffic="false"/);
  for (const permission of ['INTERNET', 'ACCESS_NETWORK_STATE', 'ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION']) {
    assert.match(xml, new RegExp(`android:name="android\\.permission\\.${permission}"`));
  }
});

test('Android: el manifiesto sin <application> falla explícitamente', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app/src/main'), { recursive: true });
  await writeFile(join(root, 'android/app/src/main/AndroidManifest.xml'), '<manifest></manifest>');
  const result = run(scripts.androidLocation, root);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /application/);
});

test('Android release: inserta la firma y falla si la plantilla no coincide', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  let result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
  let gradle = await readFile(join(root, 'android/app/build.gradle'), 'utf8');
  assert.match(gradle, /signingConfigs\s*\{/);
  assert.match(gradle, /signingConfig signingConfigs\.release/);
  assert.match(gradle, /QuePlan: firma de release/);

  const broken = await workspace(t);
  await mkdir(join(broken, 'android/app'), { recursive: true });
  await writeFile(join(broken, 'android/app/build.gradle'), 'android { namespace "x" }\n');
  result = run(scripts.androidRelease, broken);
  assert.notEqual(result.status, 0, 'no debe terminar con éxito si no insertó la firma');
  assert.match(result.stderr, /buildTypes|signingConfig|firma/i);
});

test('Android release: con claves duplicadas usa la última como Gradle', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\nstorePassword=\nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: acepta claves duplicadas con sangría si la última tiene valor', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\n  storePassword=\n\tstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: une continuaciones como Properties.load', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\nstorePassword=secreto\\\n  storePassword=\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: un comentario con barra final no arrastra la clave siguiente', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\n# nota\\\n! otra\\\nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: rechaza si la última clave duplicada queda vacía', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\nstorePassword=secreto\n  storePassword=\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /storePassword/);
});

test('Android release: rechaza propiedades de firma vacías', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\nstorePassword=\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /storePassword/);
});

test('iOS: soporta <string/>, comentarios y conserva descripciones no vacías', async t => {
  const root = await workspace(t);
  const plist = join(root, 'ios/App/App/Info.plist');
  await mkdir(join(root, 'ios/App/App'), { recursive: true });
  await writeFile(plist, `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>NSLocationWhenInUseUsageDescription</key>
  <!-- descripción existente -->
  <string>Ya configurado</string>
  <key>NSLocationAlwaysAndWhenInUseUsageDescription</key>
  <!-- pendiente -->
  <string/>
</dict>
</plist>
`);
  const result = run(scripts.iosLocation, root);
  assert.equal(result.status, 0, result.stderr);
  const xml = await readFile(plist, 'utf8');
  assert.match(xml, /<key>NSLocationWhenInUseUsageDescription<\/key>\s*<!-- descripción existente -->\s*<string>Ya configurado<\/string>/);
  assert.doesNotMatch(xml, /<string\/>/);
  assert.match(xml, /<key>NSLocationAlwaysAndWhenInUseUsageDescription<\/key>\s*<string>[^<]+<\/string>/);
  assert.equal((xml.match(/<string/g) ?? []).length, 2, 'no debe dejar un valor <string> huérfano');
});

test('iOS: conserva descripciones con espacios antes de >', async t => {
  const root = await workspace(t);
  const plist = join(root, 'ios/App/App/Info.plist');
  await mkdir(join(root, 'ios/App/App'), { recursive: true });
  await writeFile(plist, `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>NSLocationWhenInUseUsageDescription</key>
  <string >Ya configurado</string>
  <key>NSLocationAlwaysAndWhenInUseUsageDescription</key>
  <string	>También configurado</string>
</dict>
</plist>
`);
  const result = run(scripts.iosLocation, root);
  assert.equal(result.status, 0, result.stderr);
  const xml = await readFile(plist, 'utf8');
  assert.match(xml, /<string >Ya configurado<\/string>/);
  assert.match(xml, /También configurado/);
  assert.equal((xml.match(/<string/g) ?? []).length, 2, 'no debe duplicar ni insertar valores');
});

test('iOS: rechaza una entrada con formato no soportado sin escribir el plist', async t => {
  const root = await workspace(t);
  const plist = join(root, 'ios/App/App/Info.plist');
  await mkdir(join(root, 'ios/App/App'), { recursive: true });
  const original = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>NSLocationWhenInUseUsageDescription</key>
  <integer>1</integer>
</dict>
</plist>
`;
  await writeFile(plist, original);
  const result = run(scripts.iosLocation, root);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no soportada/);
  assert.equal(await readFile(plist, 'utf8'), original);
});

test('iOS: un comentario no cruza hacia otra clave al rechazar un valor no soportado', async t => {
  const root = await workspace(t);
  const plist = join(root, 'ios/App/App/Info.plist');
  await mkdir(join(root, 'ios/App/App'), { recursive: true });
  const original = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>NSLocationWhenInUseUsageDescription</key><!-- a --><integer>1</integer><key>CFBundleDisplayName</key><!-- b --><string/>
</dict>
</plist>
`;
  await writeFile(plist, original);
  const result = run(scripts.iosLocation, root);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no soportada/);
  assert.equal(await readFile(plist, 'utf8'), original);
});

test('iOS: completa descripciones vacías y agrega las ausentes', async t => {
  const root = await workspace(t);
  const plist = join(root, 'ios/App/App/Info.plist');
  await mkdir(join(root, 'ios/App/App'), { recursive: true });
  await writeFile(plist, `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>NSLocationWhenInUseUsageDescription</key>
  <string></string>
</dict>
</plist>
`);
  const result = run(scripts.iosLocation, root);
  assert.equal(result.status, 0, result.stderr);
  const xml = await readFile(plist, 'utf8');
  assert.doesNotMatch(xml, /<key>NSLocationWhenInUseUsageDescription<\/key>\s*<string>\s*<\/string>/);
  assert.match(xml, /<key>NSLocationWhenInUseUsageDescription<\/key>\s*<string>[^<]+<\/string>/);
  assert.match(xml, /<key>NSLocationAlwaysAndWhenInUseUsageDescription<\/key>\s*<string>[^<]+<\/string>/);
});

test('Android release: desescapa storeFile como Properties.load', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=missing.jks\nstoreFile=keystore\\u002Ejks\nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('iOS: conserva descripciones con espacio antes del cierre de string', async t => {
  const root = await workspace(t);
  const plist = join(root, 'ios/App/App/Info.plist');
  await mkdir(join(root, 'ios/App/App'), { recursive: true });
  await writeFile(plist, `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>NSLocationWhenInUseUsageDescription</key>
  <string>Ya configurado</string >
  <key>NSLocationAlwaysAndWhenInUseUsageDescription</key>
  <string>También configurado</string >
</dict>
</plist>
`);
  const result = run(scripts.iosLocation, root);
  assert.equal(result.status, 0, result.stderr);
  const xml = await readFile(plist, 'utf8');
  assert.match(xml, /<string>Ya configurado<\/string >/);
  assert.match(xml, /También configurado/);
  assert.equal((xml.match(/<string/g) ?? []).length, 2, 'no debe duplicar valores');
});

test('Android: conserva literales con $ en los atributos de <application>', async t => {
  const root = await workspace(t);
  const manifest = join(root, 'android/app/src/main/AndroidManifest.xml');
  await mkdir(join(root, 'android/app/src/main'), { recursive: true });
  await writeFile(manifest, `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="$&amp; $1" android:usesCleartextTraffic="true">
    </application>
</manifest>
`);
  const result = run(scripts.androidLocation, root);
  assert.equal(result.status, 0, result.stderr);
  const xml = await readFile(manifest, 'utf8');
  assert.match(xml, /android:label="\$&amp; \$1"/, 'los tokens de reemplazo deben quedar literales');
  assert.match(xml, /android:usesCleartextTraffic="false"/);
});

test('Android release: acepta : y espacios como separadores de Properties', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile:keystore.jks\nstorePassword : secreto\nkeyAlias queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: la última declaración gana aunque use otro separador', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\nstoreFile=missing.jks\nstoreFile:keystore.jks\nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: rechaza un storeFile final vacío separado por dos puntos', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\nstoreFile:\nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /storeFile/);
});

test('Android: un > dentro de un atributo no corta la etiqueta <application>', async t => {
  const root = await workspace(t);
  const manifest = join(root, 'android/app/src/main/AndroidManifest.xml');
  await mkdir(join(root, 'android/app/src/main'), { recursive: true });
  await writeFile(manifest, `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="QuePlan > planes" android:usesCleartextTraffic="true">
    </application>
</manifest>
`);
  const result = run(scripts.androidLocation, root);
  assert.equal(result.status, 0, result.stderr);
  const xml = await readFile(manifest, 'utf8');
  assert.match(xml, /android:label="QuePlan &gt; planes"|android:label="QuePlan > planes"/,
    'la etiqueta original debe conservarse');
  assert.match(xml, /<application android:label="QuePlan > planes" android:usesCleartextTraffic="false">/);
  assert.doesNotMatch(xml, /usesCleartextTraffic="false"[^>]*planes/,
    'no debe insertar texto dentro de las comillas de android:label');
});

test('Android: respeta valores con comillas simples que contienen > y comillas dobles', async t => {
  const root = await workspace(t);
  const manifest = join(root, 'android/app/src/main/AndroidManifest.xml');
  await mkdir(join(root, 'android/app/src/main'), { recursive: true });
  await writeFile(manifest, `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label='QuePlan "oficial" > planes'>
    </application>
</manifest>
`);
  const result = run(scripts.androidLocation, root);
  assert.equal(result.status, 0, result.stderr);
  const xml = await readFile(manifest, 'utf8');
  assert.match(xml, /<application android:label='QuePlan "oficial" > planes'\n\s*android:usesCleartextTraffic="false">/);
});

test('Android release: una clave escapada cuenta como la literal en la última declaración', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=missing.jks\nstore\\u0046ile=keystore.jks\nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: una clave escapada final con ruta rota debe rechazarse', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\nstore\\u0046ile=missing.jks\nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.notEqual(result.status, 0, 'Gradle usaría la última clave, también escapada');
  assert.match(result.stderr, /storeFile/);
});

test('Android release: rechaza un .env que conserva los placeholders de ejemplo', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=TU_CLAVE_PUBLICABLE\n');
  // CI exporta estos secretos en el job: se limpian para que no prevalezcan sobre
  // los placeholders del fixture y la prueba siga comprobando el rechazo.
  const result = run(scripts.androidRelease, root, NO_SUPABASE_ENV);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /VITE_SUPABASE_URL/);
  assert.match(result.stderr, /VITE_SUPABASE_PUBLISHABLE_KEY/);
});

test('Android release: acepta un .env con valores reales', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://qa-project.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_qa\n');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: expande referencias de .env como Vite antes de validar', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, '.env'),
    'TU_PROJECT=qa-project\nVITE_SUPABASE_URL=https://${TU_PROJECT}.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_qa\n');
  const result = run(scripts.androidRelease, root, { ...NO_SUPABASE_ENV, TU_PROJECT: undefined });
  assert.equal(result.status, 0, result.stderr);
});

test('Android: no confunde el texto de cleartext dentro de android:label con el atributo real', async t => {
  const root = await workspace(t);
  const manifest = join(root, 'android/app/src/main/AndroidManifest.xml');
  await mkdir(join(root, 'android/app/src/main'), { recursive: true });
  await writeFile(manifest, `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label='Texto android:usesCleartextTraffic="true" de ejemplo' android:usesCleartextTraffic="true">
    </application>
</manifest>
`);
  const result = run(scripts.androidLocation, root);
  assert.equal(result.status, 0, result.stderr);
  const xml = await readFile(manifest, 'utf8');
  assert.match(xml, /android:label='Texto android:usesCleartextTraffic="true" de ejemplo'/,
    'android:label debe quedar intacto');
  assert.match(xml, /de ejemplo' android:usesCleartextTraffic="false">/,
    'solo el atributo real debe pasar a false');
});

test('Android: agrega cleartext sin tocar un label que menciona el atributo', async t => {
  const root = await workspace(t);
  const manifest = join(root, 'android/app/src/main/AndroidManifest.xml');
  await mkdir(join(root, 'android/app/src/main'), { recursive: true });
  await writeFile(manifest, `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label='Texto android:usesCleartextTraffic="true" de ejemplo'>
    </application>
</manifest>
`);
  const result = run(scripts.androidLocation, root);
  assert.equal(result.status, 0, result.stderr);
  const xml = await readFile(manifest, 'utf8');
  assert.match(xml, /android:label='Texto android:usesCleartextTraffic="true" de ejemplo'/);
  assert.match(xml, /android:usesCleartextTraffic="false">/);
  assert.equal((xml.match(/android:usesCleartextTraffic=/g) ?? []).length, 2,
    'debe quedar el texto del label y un único atributo real');
});

test('Android release: acepta keystore.properties con finales de línea CR', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\rstorePassword=secreto\rkeyAlias=queplan\rkeyPassword=secreto\r');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: trata el form feed como espacio de Properties', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\nstorePassword\f=secreto\nkeyAlias\fqueplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: un comentario con form feed y barra final no arrastra la clave', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\n\f# nota\\\nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: un comentario en línea que menciona un placeholder no bloquea', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://qa-project.supabase.co # antes TU_PROYECTO\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_qa\n');
  const result = run(scripts.androidRelease, root);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: el entorno del proceso prevalece sobre los placeholders de .env', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=TU_CLAVE_PUBLICABLE\n');
  const result = run(scripts.androidRelease, root, {
    VITE_SUPABASE_URL: 'https://qa-project.supabase.co',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_qa',
  });
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: .env.production con valores reales prevalece sobre .env', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=TU_CLAVE_PUBLICABLE\n');
  await writeFile(join(root, '.env.production'),
    'VITE_SUPABASE_URL=https://qa-project.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_qa\n');
  const result = run(scripts.androidRelease, root, NO_SUPABASE_ENV);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: rechaza placeholders en .env.production aunque .env sea válido', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://qa-project.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_qa\n');
  await writeFile(join(root, '.env.production'),
    'VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_qa\n');
  const result = run(scripts.androidRelease, root, NO_SUPABASE_ENV);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /VITE_SUPABASE_URL/);
  assert.doesNotMatch(result.stderr, /VITE_SUPABASE_PUBLISHABLE_KEY/);
});

test('Android release: no recorta el espacio final de storeFile como haría Gradle', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  // Java Properties conserva el espacio final: Gradle buscaría "keystore.jks " y fallaría.
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks \nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.notEqual(result.status, 0, 'debe comprobar la misma ruta que usará Gradle');
  assert.match(result.stderr, /storeFile/);
});

test('Android release: tampoco recorta un espacio final escapado en storeFile', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=keystore.jks\\ \nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n');
  await writeFile(join(root, 'android/keystore.jks'), 'fake');
  const result = run(scripts.androidRelease, root);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /storeFile/);
});

test('Android release: valida la última asignación de .env, como hace dotenv', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://qa-project.supabase.co\nVITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_qa\n');
  const result = run(scripts.androidRelease, root, NO_SUPABASE_ENV);
  assert.notEqual(result.status, 0, 'la plantilla final es la que Vite empaquetaría');
  assert.match(result.stderr, /VITE_SUPABASE_URL/);
});

test('Android release: una asignación final válida no se rechaza por una anterior', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co\nVITE_SUPABASE_URL=https://qa-project.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_qa\n');
  const result = run(scripts.androidRelease, root, NO_SUPABASE_ENV);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: una variable de proceso vacía prevalece como en Vite', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=TU_CLAVE_PUBLICABLE\n');
  const result = run(scripts.androidRelease, root, {
    VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '',
  });
  assert.equal(result.status, 0, 'el valor efectivo del proceso es el vacío, no la plantilla del archivo');
});

test('Android release: lee keystore.properties como ISO-8859-1, igual que Gradle', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  // UTF-8 con un carácter no ASCII literal: Gradle decodificaría otra ruta.
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=llave-ñ.jks\nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n', 'utf8');
  await writeFile(join(root, 'android/llave-ñ.jks'), 'fake');
  const result = run(scripts.androidRelease, root, NO_SUPABASE_ENV);
  assert.notEqual(result.status, 0, 'debe comprobar la ruta que Gradle decodificaría');
  assert.match(result.stderr, /storeFile/);
});

test('Android release: un escape \\uXXXX permite rutas no ASCII en ambos decodificadores', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/keystore.properties'),
    'storeFile=llave-\\u00F1.jks\nstorePassword=secreto\nkeyAlias=queplan\nkeyPassword=secreto\n', 'latin1');
  await writeFile(join(root, 'android/llave-ñ.jks'), 'fake');
  const result = run(scripts.androidRelease, root, NO_SUPABASE_ENV);
  assert.equal(result.status, 0, result.stderr);
});

test('Android release: rechaza un build sincronizado con otro entorno', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://qa-project.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_qa\n');
  const result = run(scripts.androidRelease, root, NO_SUPABASE_ENV, { buildEnv: {
    VITE_SUPABASE_URL: 'https://old-project.supabase.co',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_old',
  } });
  assert.notEqual(result.status, 0, 'no debe aprobar assets que Vite no construyó con el entorno actual');
  assert.match(result.stderr, /android:sync|compilación|assets/);
});

test('Android release: exige la huella del build y de los assets copiados', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android/app'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  const result = run(scripts.androidRelease, root, NO_SUPABASE_ENV, { buildEnv: false });
  assert.notEqual(result.status, 0, 'sin huella no se puede vincular la firma con el build');
  assert.match(result.stderr, /android:sync|compilación|assets/);
});

test('Android release: valida el entorno antes de sincronizar', async t => {
  const root = await workspace(t);
  await mkdir(join(root, 'android'), { recursive: true });
  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://qa-project.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_qa\n');
  const valid = run(scripts.androidRelease, root, NO_SUPABASE_ENV, { args: ['--check-env'], buildEnv: false });
  assert.equal(valid.status, 0, valid.stderr);

  await writeFile(join(root, '.env'),
    'VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=TU_CLAVE_PUBLICABLE\n');
  const invalid = run(scripts.androidRelease, root, NO_SUPABASE_ENV, { args: ['--check-env'], buildEnv: false });
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /valores de ejemplo/);
  assert.doesNotMatch(invalid.stderr, /No existe android|huella/);

  const packageJson = JSON.parse(await readFile('package.json', 'utf8'));
  assert.match(packageJson.scripts['android:release:prepare'],
    /^node scripts\/configure-android-release\.mjs --check-env && npm run android:sync && node scripts\/configure-android-release\.mjs$/);
});

test('Android release: el build real emite una huella aceptada por la preparación', async t => {
  const root = await workspace(t);
  const env = {
    VITE_SUPABASE_URL: 'https://qa-project.supabase.co',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_qa',
  };
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const outDir = join(root, 'dist');
  await build({ configFile: resolve('vite.config.ts'), logLevel: 'silent', build: { outDir } });
  const stamp = await readFile(join(outDir, 'queplan-build-env.json'), 'utf8');
  assert.deepEqual(JSON.parse(stamp), env);

  await mkdir(join(root, 'android/app/src/main/assets/public'), { recursive: true });
  await writeFile(join(root, 'android/app/build.gradle'), GRADLE_TEMPLATE);
  await writeFile(join(root, 'android/app/src/main/assets/public/queplan-build-env.json'), stamp);
  const result = run(scripts.androidRelease, root, env, { buildEnv: false });
  assert.equal(result.status, 0, result.stderr);
});
