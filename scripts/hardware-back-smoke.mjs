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

test('Retroceso desde catálogo de prueba vuelve al mapa que lo abrió', async t => {
  const page = await open(t, '/map');
  await page.getByText('Catálogo y ubicación', { exact: true }).click();
  await page.waitForURL(base + '/test');
  await back(page);
  await page.waitForURL(base + '/map');
});
