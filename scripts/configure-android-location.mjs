import { readFile, writeFile } from 'node:fs/promises';

const file = 'android/app/src/main/AndroidManifest.xml';
let xml = await readFile(file, 'utf8');
const permissions = [
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
];
for (const permission of permissions) {
  if (!xml.includes(permission)) {
    xml = xml.replace('</manifest>',
      `    <uses-permission android:name="${permission}" />\n</manifest>`);
  }
}
await writeFile(file, xml);
console.log('Permisos de ubicación Android revisados.');
