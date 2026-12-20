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
  // Cubre <string>...</string>, <string/>, y comentarios/espacios entre la clave y el valor.
  // El comentario se ancla a su primer `-->` para no tragarse claves posteriores al retroceder.
  // XML admite espacios antes de `>`: `<string >valor</string >` también es una descripción válida.
  const existing = new RegExp(
    `<key>${key}</key>(?:\\s|<!--(?:(?!-->)[\\s\\S])*?-->)*<string(?:\\s*/>|\\s*>([\\s\\S]*?)<\/string\\s*>)`,
  );
  const match = plist.match(existing);
  if (match) {
    if (match[1] !== undefined && match[1].trim().length > 0) continue;
    plist = plist.replace(existing, entry);
    changed = true;
    continue;
  }
  if (plist.includes(`<key>${key}</key>`)) {
    throw new Error(`Info.plist contiene una entrada no soportada para ${key}; se esperaba un <string>.`);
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
