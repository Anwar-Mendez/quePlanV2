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

/**
 * Une líneas continuadas como Java `Properties.load`: una barra invertida
 * impar al final continúa en la línea siguiente, cuya sangría se ignora.
 */
function joinContinuations(text) {
  const result = [];
  let current = '';
  let continuing = false;
  for (const line of text.split(/\r?\n/)) {
    // Un comentario de Java Properties ocupa una sola línea física: su barra
    // final no arrastra la propiedad siguiente hacia el comentario.
    if (!continuing && /^[ \t]*[#!]/.test(line)) {
      result.push(line);
      continue;
    }
    current = continuing ? current + line.replace(/^[ \t]+/, '') : line;
    const trailingBackslashes = current.match(/\\+$/)?.[0].length ?? 0;
    if (trailingBackslashes % 2 === 1) {
      current = current.slice(0, -1);
      continuing = true;
      continue;
    }
    result.push(current);
    current = '';
    continuing = false;
  }
  if (continuing) result.push(current);
  return result.join('\n');
}

/**
 * Deshace los escapes de Java Properties (`\uXXXX`, `\\`, `\:`, `\ `) para
 * comprobar la ruta que Gradle deriva, no el texto crudo del archivo.
 */
function unescapeProperty(value) {
  return value.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, escape) => {
    if (escape.length === 5 && escape[0] === 'u')
      return String.fromCharCode(parseInt(escape.slice(1), 16));
    switch (escape) {
      case 't': return '\t';
      case 'n': return '\n';
      case 'r': return '\r';
      case 'f': return '\f';
      default: return escape;
    }
  });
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

  // No confiar en que los reemplazos coincidieron: una plantilla distinta debe fallar.
  if (!gradle.includes(marker) || !/\bsigningConfigs\s*\{/.test(gradle) ||
      !/signingConfig signingConfigs\.release/.test(gradle)) {
    throw new Error('No se pudo insertar la configuración de firma: la plantilla de android/app/build.gradle no contiene signingConfigs/buildTypes reconocibles.');
  }

  await writeFile(buildGradle, gradle);
}

const hasKeystore = await exists(keystoreProperties);
if (hasKeystore) {
  const properties = joinContinuations(await readFile(keystoreProperties, 'utf8'));
  const required = ['storeFile', 'storePassword', 'keyAlias', 'keyPassword'];
  const values = Object.fromEntries(required.map(key => {
    // Solo espacios/tabulaciones: `\s*` consumiría el salto de línea y leería la clave siguiente.
    // Java Properties separa con `=`, `:` o espacio, así que una declaración final
    // con otro separador debe contar: Gradle (`Properties.load`) se queda con la
    // última aparición de una clave duplicada, sea cual sea su separador.
    const matches = [...properties.matchAll(
      new RegExp(`^[ \\t]*${key}(?:[ \\t]*[=:][ \\t]*|[ \\t]+)(.*)$`, 'gm'))];
    const value = matches.at(-1)?.[1]?.trim();
    return [key, value];
  }));
  const missing = required.filter(key => !values[key]);
  if (missing.length > 0) {
    throw new Error(`android/keystore.properties no define o deja vacío: ${missing.join(', ')}.`);
  }
  const storeFile = unescapeProperty(values.storeFile ?? '');
  const storePath = storeFile && (isAbsolute(storeFile) ? storeFile : join('android', storeFile));
  if (!storePath || !(await exists(storePath))) {
    throw new Error('El storeFile de android/keystore.properties no existe o no es accesible.');
  }
}

console.log('Configuración de firma release aplicada en android/app/build.gradle.');
console.log(hasKeystore
  ? 'Se usará android/keystore.properties (ignorado por Git).'
  : 'No existe android/keystore.properties: assembleRelease generará un APK sin firmar.');
