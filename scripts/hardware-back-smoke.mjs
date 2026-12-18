import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4173';
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {});
after(() => browser.close());

async function open(t, path) {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  t.after(() => page.close());
  await page.route('**/rest/v1/rpc/buscar_lugares_v2', route => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/lugares?**', route => route.fulfill({ json: [] }));
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
  await page.goto(base + path);
  await page.locator('ion-app.hydrated').waitFor();
  // Esperar a que Ionic haya conectado el evento DOM de retroceso.
  await page.waitForFunction(() => {
    let connected = false;
    const probe = (event) => {
      connected = true;
      event.detail.register(10000, () => {});
    };
    document.addEventListener('ionBackButton', probe, { once: true });
    document.dispatchEvent(new Event('backbutton'));
    document.removeEventListener('ionBackButton', probe);
    return connected;
  });
  return page;
}

async function back(page) {
  await page.evaluate(() => document.dispatchEvent(new Event('backbutton')));
}

test('Retroceso desde una ficha abierta directamente cae en Explorar y no sale de la app', async t => {
  const page = await open(t, '/places/no-valido');
  await page.getByRole('heading', { name: 'Lugar no encontrado' }).waitFor();
  await back(page);
  await page.waitForURL(base + '/explore');
  await page.getByRole('heading', { name: 'Cancún', exact: true }).waitFor();
  await back(page);
  assert.equal(new URL(page.url()).pathname, '/explore');
});


test('Mapa y /test ofrecen recuperación si falla la carga del módulo diferido', async t => {
  for (const [path, heading] of [
    ['/map', 'Explora el mapa.'],
    ['/test', 'Búsqueda híbrida (QA)'],
  ]) {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
    t.after(() => page.close());
    let failChunks = true;
    let failedChunks = 0;
    let loadedChunks = 0;
    await page.route(/\/assets\/(map|test)\.page-.*\.js$/, route => {
      if (failChunks) {
        failedChunks++;
        return route.abort();
      }
      loadedChunks++;
      return route.continue();
    });
    await page.route('**/rest/v1/rpc/buscar_lugares_v2', route => route.fulfill({ json: [] }));
    await page.route('**/rest/v1/lugares?**', route => route.fulfill({ json: [] }));
    await page.route('https://tile.openstreetmap.org/**', route => route.abort());

    await page.goto(base + path);
    await page.getByRole('alert').filter({ hasText: 'No se pudo abrir esta pantalla.' }).waitFor();
    await page.locator('ion-tab-button[tab="explore"]').waitFor();
    assert.ok(failedChunks >= 1);
    failChunks = false;
    await page.getByRole('button', { name: 'Recargar la aplicación' }).click();
    await page.getByRole('heading', { name: heading }).waitFor();
    assert.ok(loadedChunks >= 1);
  }
});
