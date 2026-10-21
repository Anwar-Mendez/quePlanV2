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
  if (plist.includes(`<key>${key}</key>`)) continue;
  const lastDictClose = plist.lastIndexOf('</dict>');
  if (lastDictClose === -1) {
    throw new Error('Info.plist no contiene un diccionario XML válido.');
  }
  const entry = `\t<key>${key}</key>\n\t<string>${usage}</string>\n`;
  plist = plist.slice(0, lastDictClose) + entry + plist.slice(lastDictClose);
  changed = true;
}

if (changed) await writeFile(plistPath, plist, 'utf8');
console.log('Permisos de ubicación iOS comprobados en Info.plist.');
