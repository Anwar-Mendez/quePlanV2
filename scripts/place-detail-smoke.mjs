import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const PREVIEW_URL = 'http://127.0.0.1:4173';
const SELECTED_ID = '22222222-2222-4222-8222-222222222222';
const TRANSPARENT_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

function wkbPoint(lng, lat) {
  const bytes = Buffer.alloc(25);
  bytes.writeUInt8(1, 0); // little-endian EWKB
  bytes.writeUInt32LE(0x20000001, 1); // Point + SRID
  bytes.writeUInt32LE(4326, 5);
  bytes.writeDoubleLE(lng, 9);
  bytes.writeDoubleLE(lat, 17);
  return bytes.toString('hex');
}

const places = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    nombre: 'Lugar Alfa',
    descripcion: 'Un lugar alfa de prueba.',
    direccion: 'Avenida Alfa 1',
    ubicacion: wkbPoint(-86.855, 21.132),
    precio_min_mxn: 100,
    precio_max_mxn: 200,
    duracion_minutos: 60,
    horarios_texto: 'Lun-Vie 09:00-18:00',
    publico_objetivo: 'ambos',
    categorias: [{ nombre: 'Cafetería' }],
  },
  {
    id: SELECTED_ID,
    nombre: 'Lugar Beta',
    descripcion: 'Un lugar beta de prueba.',
    direccion: 'Calle Beta 123',
    ubicacion: wkbPoint(-86.847, 21.138),
    precio_min_mxn: 180,
    precio_max_mxn: 320,
    duracion_minutos: 90,
    horarios_texto: 'Mar-Dom 12:00-22:00',
    publico_objetivo: 'residente',
    categorias: [{ nombre: 'Restaurante' }],
  },
];

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const browser = await chromium.launch({
  ...(executablePath ? { executablePath, args: ['--no-sandbox'] } : {}),
});
try {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: TRANSPARENT_PNG }),
  );
  await page.route('**/rest/v1/lugares?**', async (route) => {
    const url = new URL(route.request().url());
    const idFilter = url.searchParams.get('id');
    const matching = idFilter?.startsWith('eq.')
      ? places.filter((place) => place.id === decodeURIComponent(idFilter.slice(3)))
      : places;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(matching),
    });
  });

  await page.goto(`${PREVIEW_URL}/map`, { waitUntil: 'domcontentloaded' });
  await page.locator('.leaflet-marker-icon[title="Lugar Beta"]').click({ timeout: 20000 });
  await page.getByRole('heading', { name: 'Lugar Beta' }).waitFor();
  await page.getByRole('button', { name: 'Ver ficha del comercio' }).click();
  await page.waitForURL(`**/places/${SELECTED_ID}`);
  await page.getByRole('heading', { name: 'Lugar Beta', level: 1 }).waitFor({ timeout: 5000 });
  await page.getByText('Un lugar beta de prueba.', { exact: true }).waitFor();
  await page.getByText('Calle Beta 123', { exact: true }).waitFor();
  await page.waitForTimeout(500);
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/ficha-remota.png', fullPage: true });

  await page.goto(`${PREVIEW_URL}/places/cafe-nomada`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Café Nómada', level: 1 }).waitFor();

  await page.goto(`${PREVIEW_URL}/places/99999999-9999-4999-8999-999999999999`, {
    waitUntil: 'domcontentloaded',
  });
  await page.getByRole('heading', { name: 'Lugar no encontrado', level: 1 }).waitFor();

  assert.deepEqual(errors, []);
  console.log('Éxito: ficha remota, ficha local y estado no encontrado.');
} finally {
  await browser.close();
}
