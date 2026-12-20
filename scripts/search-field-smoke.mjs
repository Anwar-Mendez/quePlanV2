import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { chromium } from 'playwright';

const base = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {});
after(() => browser.close());

test('El campo de búsqueda de /test nombra el input nativo con su etiqueta accesible', async t => {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  t.after(() => page.close());
  await page.route('**/rest/v1/rpc/buscar_lugares_v2', route => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/lugares?**', route => route.fulfill({ json: [] }));
  await page.goto(base + '/test');
  await page.locator('ion-app.hydrated').waitFor();
  // En móvil el campo de escritorio está oculto: se espera a que exista, no a que sea visible.
  await page.locator('ion-searchbar').first().waitFor({ state: 'attached' });

  // IonSearchbar fija `aria-label="search text"` en el input nativo y no reenvía el
  // del host: se comprueba el input real (con o sin shadow DOM) y el árbol a11y.
  // SearchField aplica el nombre en un useEffect tras resolver getInputElement():
  // se espera a ese efecto antes de leer, o la lectura vería null o "search text".
  await page.waitForFunction(expected => [...document.querySelectorAll('ion-searchbar')].every(element => {
    const input = element.shadowRoot?.querySelector('input') ?? element.querySelector('input');
    return input?.getAttribute('aria-label') === expected;
  }), 'Buscar lugares en el catálogo', { timeout: 5000 }).catch(() => {
    // Si el nombre nunca llega, las aserciones de abajo informan del valor leído.
  });
  const labels = await page.locator('ion-searchbar').evaluateAll(elements => elements.map(element => {
    const input = element.shadowRoot?.querySelector('input') ?? element.querySelector('input');
    return input?.getAttribute('aria-label') ?? null;
  }));
  assert.ok(labels.length >= 1, 'debe existir al menos un campo de búsqueda');
  for (const label of labels) {
    assert.equal(label, 'Buscar lugares en el catálogo',
      'el input nativo debe exponer el nombre accesible en español, no "search text"');
  }
  await page.getByRole('searchbox', { name: 'Buscar lugares en el catálogo' }).first().waitFor();
});
