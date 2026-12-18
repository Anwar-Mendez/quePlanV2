import { readFile, writeFile } from 'node:fs/promises';

const plistPath = 'ios/App/App/Info.plist';
let plist = await readFile(plistPath, 'utf8');

const usage = 'QuéPlan! utiliza tu ubicación únicamente cuando la solicitas para mostrar tu posición. Puedes explorar lugares sin compartirla.';
const keys = [
  'NSLocationWhenInUseUsageDescription',
  'NSLocationAlwaysAndWhenInUseUsageDescription',
];

let changed = false;
for (const key of keys) {
  const entry = `<key>${key}</key>\n\t<string>${usage}</string>`;
  const existing = new RegExp(`<key>${key}</key>\\s*<string>([\\s\\S]*?)</string>`);
  const match = plist.match(existing);
  if (match) {
    if (match[1].trim().length > 0) continue;
    plist = plist.replace(existing, entry);
    changed = true;
    continue;
  }
  if (plist.includes(`<key>${key}</key>`)) {
    // Clave presente sin <string>: se reemplaza por la entrada completa.
    plist = plist.replace(`<key>${key}</key>`, entry);
    changed = true;
    continue;
  }
  const lastDictClose = plist.lastIndexOf('</dict>');
  if (lastDictClose === -1) {
    throw new Error('Info.plist no contiene un diccionario XML válido.');
  }
  plist = plist.slice(0, lastDictClose) + `\t${entry}\n` + plist.slice(lastDictClose);
  changed = true;
}

if (changed) await writeFile(plistPath, plist, 'utf8');
console.log('Permisos de ubicación iOS comprobados en Info.plist.');
