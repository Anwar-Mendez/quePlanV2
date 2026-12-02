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

// Android 9+ ya bloquea HTTP por defecto; se declara para que un cambio del
// template no habilite tráfico en claro sin una revisión explícita.
if (!xml.includes('android:usesCleartextTraffic')) {
  xml = xml.replace(/<application\b[^>]*>/, (tag) =>
    tag.replace(/>$/, '\n        android:usesCleartextTraffic="false">'));
}

await writeFile(file, xml);
console.log('Permisos Android revisados: INTERNET, red, ubicación y tráfico en claro bloqueado.');
