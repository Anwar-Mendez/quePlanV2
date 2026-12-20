import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';

const host = '127.0.0.1';
const port = 4173;
const outDir = await mkdtemp(join(tmpdir(), 'queplan-smoke-'));
const suites = ['home', 'plan', 'profile', 'place-detail', 'hardware-back', 'geolocation', 'offline-plan-ui', 'offline-plan-storage', 'search-field', 'test-page'];
let server;
try {
  process.env.VITE_SUPABASE_URL = 'https://catalog.example.invalid';
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'queplan-smoke';
  await build({ build: { outDir } });
  server = await preview({ build: { outDir }, preview: { host, port, strictPort: true } });
  const browserTests = spawn(process.execPath, [
    '--test', '--test-concurrency=2',
    ...suites.map(suite => `scripts/${suite}-smoke.mjs`),
  ], {
    stdio: 'inherit',
    env: { ...process.env, PREVIEW_URL: `http://${host}:${port}` },
  });
  const [code] = await once(browserTests, 'exit');
  process.exitCode = code ?? 1;
} finally {
  await server?.close();
  await rm(outDir, { recursive: true, force: true });
}
