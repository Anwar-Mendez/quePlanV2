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
  // Properties.load acepta CR, LF y CRLF; el espacio en blanco es espacio,
  // tabulador y form feed (\f).
  for (const line of text.split(/\r\n|\r|\n/)) {
    // Un comentario de Java Properties ocupa una sola línea física: su barra
    // final no arrastra la propiedad siguiente hacia el comentario.
    if (!continuing && /^[ \t\f]*[#!]/.test(line)) {
      result.push(line);
      continue;
    }
    current = continuing ? current + line.replace(/^[ \t\f]+/, '') : line;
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

/**
 * Divide una línea lógica como `Properties.load`: la clave llega hasta el
 * primer `=`, `:` o espacio sin escapar, y el valor va después del separador.
 * Devuelve null en comentarios y líneas vacías.
 */
function parseProperty(line) {
  if (/^[ \t\f]*([#!]|$)/.test(line)) return null;
  const match = line.match(/^[ \t\f]*((?:\\.|[^ \t\f:=])+)(?:[ \t\f]*[=:][ \t\f]*|[ \t\f]+)?(.*)$/);
  return match ? [match[1], match[2]] : null;
}

/**
 * Valor efectivo de una variable de .env como lo lee dotenv: sin comillas y sin
 * el comentario en línea. Se valida el valor, no la línea cruda, para no rechazar
 * una URL válida cuyo comentario mencione un placeholder.
 */
function envValue(env, name) {
  // dotenv aplica la última asignación de una clave repetida en el mismo archivo:
  // debe validarse la que Vite empaquetaría, no una anterior que la oculte.
  const line = env.split(/\r\n|\r|\n/).filter(entry => entry.startsWith(`${name}=`)).at(-1);
  if (line === undefined) return undefined;
  const raw = line.slice(name.length + 1).trim();
  const quote = raw[0];
  if (quote === '"' || quote === "'") {
    const end = raw.indexOf(quote, 1);
    return end === -1 ? raw.slice(1) : raw.slice(1, end);
  }
  return raw.split('#')[0].trim();
}

/**
 * Valor efectivo de una variable pública como lo resuelve Vite en un build de
 * producción, de mayor a menor prioridad: entorno del proceso,
 * `.env.production.local`, `.env.production`, `.env.local` y `.env`.
 * Una variable del proceso prevalece siempre, incluso vacía: es el valor que Vite
 * empaquetaría, así que la comprobación debe usar exactamente ese.
 */
const ENV_FILES = ['.env.production.local', '.env.production', '.env.local', '.env'];

async function effectiveEnvValue(name) {
  const fromProcess = process.env[name];
  if (fromProcess !== undefined) return fromProcess;
  for (const file of ENV_FILES) {
    if (!(await exists(file))) continue;
    const value = envValue(await readFile(file, 'utf8'), name);
    if (value !== undefined) return value;
  }
  return undefined;
}

if (!(await exists('android'))) {
  throw new Error('No existe android/. Ejecuta primero npm run android:init.');
}

// Un valor de plantilla compilaría un APK que apunta a un proyecto inexistente.
// Se comprueba el valor efectivo que Vite empaquetaría, no solo el de .env.
const placeholders = [];
for (const name of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']) {
  const value = await effectiveEnvValue(name);
  if (value !== undefined && /TU_[A-Z_]+/.test(value)) placeholders.push(name);
}
if (placeholders.length > 0) {
  throw new Error(`El entorno de compilación conserva valores de ejemplo en ${placeholders.join(', ')}: sustitúyelos por la URL y la clave publicable del proyecto antes de compilar el release.`);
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
  // Properties.load(InputStream) decodifica los bytes como ISO-8859-1, no como UTF-8:
  // se lee igual para comprobar la misma ruta que Gradle abrirá.
  const properties = joinContinuations(await readFile(keystoreProperties, 'latin1'));
  const required = ['storeFile', 'storePassword', 'keyAlias', 'keyPassword'];
  // Gradle (`Properties.load`) decodifica la clave y se queda con su última
  // aparición: la forma escapada (`store\u0046ile`) y la literal compiten por el
  // mismo valor, con cualquier separador (`=`, `:` o espacio).
  const values = Object.fromEntries(required.map(key => [key, '']));
  for (const line of properties.split('\n')) {
    const entry = parseProperty(line);
    if (!entry) continue;
    const key = unescapeProperty(entry[0]);
    // Java conserva el espacio final del valor (también el escapado): no se recorta,
    // así que la ruta comprobada es la misma que Gradle usará para firmar.
    if (required.includes(key)) values[key] = entry[1];
  }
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
