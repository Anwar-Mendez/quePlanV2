import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Simulación conceptual de una actualización OTA de recursos web.
 * No descarga ni reemplaza el bundle de la app: reproduce el contrato
 * (manifiesto, checksum, versión activa y rollback) en un directorio temporal.
 */

const root = join(tmpdir(), 'queplan-ota-simulation');
const currentFile = join(root, 'current.json');
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const currentVersion = packageJson.version;
const nextVersion = currentVersion.replace(/(\d+)$/, (_, patch) => String(Number(patch) + 1));

await rm(root, { recursive: true, force: true });

async function createBundle(version) {
  const directory = join(root, 'versions', version);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, 'index.html'),
    `<!doctype html><html><body><h1>QuéPlan! ${version}</h1><script src="app.js"></script></body></html>\n`);
  await writeFile(join(directory, 'app.js'),
    `window.QUE_PLAN_VERSION = ${JSON.stringify(version)};\n`);
  return directory;
}

async function bundleChecksum(directory) {
  const hash = createHash('sha256');
  for (const file of ['index.html', 'app.js']) {
    hash.update(file);
    hash.update('\0');
    hash.update(await readFile(join(directory, file)));
    hash.update('\0');
  }
  return hash.digest('hex');
}

async function activate(version, directory, previous) {
  const entry = { version, directory, sha256: await bundleChecksum(directory), previous };
  const temporary = `${currentFile}.tmp`;
  await writeFile(temporary, `${JSON.stringify(entry, null, 2)}\n`);
  await rename(temporary, currentFile); // Cambio atómico del puntero.
  return entry;
}

async function readCurrent() {
  return JSON.parse(await readFile(currentFile, 'utf8'));
}

const firstDirectory = await createBundle(currentVersion);
const first = await activate(currentVersion, firstDirectory, null);
console.log(`1. Versión activa: ${first.version} · sha256 ${first.sha256.slice(0, 16)}…`);

const updateDirectory = await createBundle(nextVersion);
const update = {
  version: nextVersion,
  sha256: await bundleChecksum(updateDirectory),
};
const manifestFile = join(root, 'manifest.json');
await writeFile(manifestFile, `${JSON.stringify(update, null, 2)}\n`);
console.log(`2. Manifiesto remoto: ${update.version} · sha256 ${update.sha256.slice(0, 16)}…`);

// Descarga a staging y valida checksum + versión antes de activar.
const staging = join(root, 'staging', update.version);
await cp(join(root, 'versions', update.version), staging, { recursive: true });
const downloaded = JSON.parse(await readFile(manifestFile, 'utf8'));
assert.equal(await bundleChecksum(staging), downloaded.sha256, 'El checksum descargado no coincide.');
const declared = (await readFile(join(staging, 'app.js'), 'utf8'))
  .match(/QUE_PLAN_VERSION = "([^"]+)"/)?.[1];
assert.equal(declared, downloaded.version, 'La versión del bundle no coincide con el manifiesto.');
console.log('3. Descarga validada: checksum y versión coinciden.');

const previous = { version: first.version, directory: first.directory, sha256: first.sha256 };
const active = await activate(downloaded.version, staging, previous);
assert.equal((await readCurrent()).version, nextVersion);
console.log(`4. Versión activa: ${active.version} · rollback disponible a ${previous.version}.`);

const rollback = await activate(previous.version, previous.directory, null);
assert.equal(rollback.version, currentVersion);
assert.equal(await bundleChecksum(previous.directory), previous.sha256);
console.log(`5. Rollback verificado: ${rollback.version} · bundle anterior intacto.`);
console.log(`Directorio de la simulación: ${root}`);
