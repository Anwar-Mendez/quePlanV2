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
} finally {
  await browser.close();
}
