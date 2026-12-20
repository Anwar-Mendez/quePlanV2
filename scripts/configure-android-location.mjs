import { readFile, writeFile } from 'node:fs/promises';

const file = 'android/app/src/main/AndroidManifest.xml';
let xml = await readFile(file, 'utf8');
const permissions = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
];
for (const permission of permissions) {
  if (!xml.includes(`android:name="${permission}"`)) {
    xml = xml.replace('</manifest>',
      `    <uses-permission android:name="${permission}" />\n</manifest>`);
  }
}

// Los valores entrecomillados pueden contener `>`: sin respetarlos el match se
// corta a mitad de atributo y el texto nuevo caería dentro de las comillas.
const applicationTag = xml.match(/<application\b(?:[^>"']|"[^"]*"|'[^']*')*>/)?.[0];
if (!applicationTag) {
  throw new Error('AndroidManifest.xml no contiene una etiqueta <application> válida.');
}
// Se fuerza el valor: un atributo preexistente con "true" no debe conservarse.
// Se recorren los atributos como unidades (nombre + valor entrecomillado), así
// que un texto como android:usesCleartextTraffic="true" dentro del android:label
// de otro atributo no se confunde con el atributo real ni se reescribe.
const attribute = /([A-Za-z_][\w:.-]*)(\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g;
let cleartextFound = false;
const rewrittenTag = applicationTag.replace(attribute, (match, name) => {
  if (name !== 'android:usesCleartextTraffic') return match;
  cleartextFound = true;
  return 'android:usesCleartextTraffic="false"';
});
const blockedTag = cleartextFound
  ? rewrittenTag
  : applicationTag.replace(/\s*(\/?)>$/, (_match, slash) =>
    `\n        android:usesCleartextTraffic="false"${slash}>`);
// Con función de reemplazo el texto se inserta literal: `$&`, `$1` u otro token
// de reemplazo presente en los atributos no se interpreta como patrón.
xml = xml.replace(applicationTag, () => blockedTag);

await writeFile(file, xml);
console.log('Permisos Android revisados: INTERNET, red, ubicación y tráfico en claro bloqueado.');
