import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { chromium } from 'playwright';

const base = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {});
after(() => browser.close());

test('La página /test no muestra una respuesta híbrida decodificada después del timeout', async t => {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  await page.route('**/rest/v1/rpc/buscar_lugares_v2', route => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/lugares?**', route => route.fulfill({ json: [] }));
  await page.goto(base + '/test');
  await page.locator('ion-app.hydrated').waitFor();
  await page.evaluate(() => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (!String(input).includes('/functions/v1/buscar-lugares-hibrido')) return originalFetch(input, init);
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: () => {
          window.__qpHybridJsonPending = true;
          return new Promise(resolve => setTimeout(() => resolve({
            version_ranking: 2, modo: 'vacio', motivo_fallback: null, resultados: [],
          }), 11_000));
        },
      });
    };
  });
  await page.clock.install();
  await page.getByRole('button', { name: 'Probar búsqueda híbrida' }).click();
  await page.waitForFunction(() => window.__qpHybridJsonPending === true);

  // El body termina de decodificar un segundo después de que la página aborta.
  await page.clock.fastForward(11_000);
  const section = page.locator('section[aria-label="Prueba de búsqueda híbrida"]');
  await section.getByText('Buscando por similitud…').waitFor({ state: 'detached' });
  const content = await section.textContent();
  assert.match(content ?? '', /La búsqueda agotó el tiempo de espera/);
  assert.doesNotMatch(content ?? '', /No encontramos lugares para este contexto/,
    'el resultado tardío no debe sustituir el error de timeout');
});
