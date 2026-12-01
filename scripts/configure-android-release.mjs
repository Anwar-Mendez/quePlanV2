import { access, readFile, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { isAbsolute, join } from 'node:path';

const buildGradle = 'android/app/build.gradle';
const keystoreProperties = 'android/keystore.properties';
const marker = '// QuePlan: firma de release (generado por scripts/configure-android-release.mjs)';

async function exists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

if (!(await exists('android'))) {
  throw new Error('No existe android/. Ejecuta primero npm run android:init.');
}

let gradle = await readFile(buildGradle, 'utf8');

if (!gradle.includes(marker)) {
  const signingSetup = `
${marker}
def keystoreProperties = new Properties()
def keystorePropertiesFile = rootProject.file("keystore.properties")
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}

android {`;

  gradle = gradle.replace(/^android\s*\{/m, signingSetup.trimStart());

  gradle = gradle.replace(/(\n\s*buildTypes\s*\{\s*\n\s*release\s*\{)/, `$1
            if (keystorePropertiesFile.exists()) {
                signingConfig signingConfigs.release
            }`);

  gradle = gradle.replace(/(\n\s*buildTypes\s*\{)/, `
    signingConfigs {
        release {
            if (keystorePropertiesFile.exists()) {
                storeFile rootProject.file(keystoreProperties["storeFile"])
                storePassword keystoreProperties["storePassword"]
                keyAlias keystoreProperties["keyAlias"]
                keyPassword keystoreProperties["keyPassword"]
            }
        }
    }
$1`);

  await writeFile(buildGradle, gradle);
}

const hasKeystore = await exists(keystoreProperties);
if (hasKeystore) {
  const properties = await readFile(keystoreProperties, 'utf8');
  const required = ['storeFile', 'storePassword', 'keyAlias', 'keyPassword'];
  const missing = required.filter(key => !new RegExp(`^${key}\\s*=`, 'm').test(properties));
  if (missing.length > 0) {
    throw new Error(`android/keystore.properties no define: ${missing.join(', ')}.`);
  }
  const storeFile = properties.match(/^storeFile\s*=\s*(.+)$/m)?.[1]?.trim();
  const storePath = storeFile && (isAbsolute(storeFile) ? storeFile : join('android', storeFile));
  if (!storePath || !(await exists(storePath))) {
    throw new Error('El storeFile de android/keystore.properties no existe o no es accesible.');
  }
}

console.log('Configuración de firma release aplicada en android/app/build.gradle.');
console.log(hasKeystore
  ? 'Se usará android/keystore.properties (ignorado por Git).'
  : 'No existe android/keystore.properties: assembleRelease generará un APK sin firmar.');
