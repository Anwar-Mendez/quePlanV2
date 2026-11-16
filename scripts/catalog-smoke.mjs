import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:4173/test', { waitUntil: 'networkidle' });
  await page.getByText('Cafetería 2D Sugart Av. la Luna', { exact: true }).waitFor({ timeout: 20000 });
  await page.getByText('Nyam Nyam Korean BBQ', { exact: true }).waitFor({ timeout: 20000 });
  assert.equal(await page.getByText('Café Brisa (DEMO)', { exact: true }).count(), 0);
  assert.equal(await page.getByText('Mesa Coral (DEMO)', { exact: true }).count(), 0);
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/catalogo-andy-movil.png', fullPage: true });
  await page.locator('ion-input').nth(0).locator('input').fill('0');
  await page.locator('ion-input').nth(1).locator('input').fill('50');
  await page.getByRole('button', { name: 'Buscar lugares' }).click();
  await page.getByText('No encontramos lugares para estos filtros.').waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'Restablecer filtros' }).click();
  await page.getByText('Divino Pinto - Art & Wine Experiences', { exact: true }).waitFor({ timeout: 20000 });
  assert.deepEqual(errors, []);
  console.log('Éxito: catálogo, presupuesto, estado vacío y restablecimiento.');

  // Regresión de mapa: un marcador real debe navegar por su propio ID, no por un slug fijo.
  const selectedId = '22222222-2222-4222-8222-222222222222';
  function wkbPoint(lng, lat) {
    const bytes = Buffer.alloc(25);
    bytes.writeUInt8(1, 0); // little-endian EWKB
    bytes.writeUInt32LE(0x20000001, 1); // Point + SRID
    bytes.writeUInt32LE(4326, 5);
    bytes.writeDoubleLE(lng, 9);
    bytes.writeDoubleLE(lat, 17);
    return bytes.toString('hex');
  }
  await page.route('**/rest/v1/lugares?**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: '11111111-1111-4111-8111-111111111111',
          nombre: 'Lugar Alfa',
          ubicacion: wkbPoint(-86.855, 21.132),
          precio_min_mxn: 100,
          categorias: [{ nombre: 'Cafetería' }],
        },
        {
          id: selectedId,
          nombre: 'Lugar Beta',
          ubicacion: wkbPoint(-86.847, 21.138),
          precio_min_mxn: 180,
          categorias: [{ nombre: 'Restaurante' }],
        },
      ]),
    });
  });
  await page.goto('http://127.0.0.1:4173/map', { waitUntil: 'domcontentloaded' });
  await page.locator('.leaflet-marker-icon[title="Lugar Beta"]').click({ timeout: 20000 });
  await page.getByRole('heading', { name: 'Lugar Beta' }).waitFor();
  await page.getByRole('button', { name: 'Ver ficha del comercio' }).click();
  await page.waitForURL(`**/places/${selectedId}`);
  assert.equal(new URL(page.url()).pathname, `/places/${selectedId}`);
  assert.deepEqual(errors, []);
  console.log('Éxito: el pin seleccionado navega por su ID real.');

} finally {
  await browser.close();
}
