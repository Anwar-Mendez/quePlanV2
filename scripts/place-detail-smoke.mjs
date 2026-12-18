import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { after, test } from 'node:test';
import { chromium } from 'playwright';

const PREVIEW_URL = 'http://127.0.0.1:4173';
const SELECTED_ID = '22222222-2222-4222-8222-222222222222';
const TRANSPARENT_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

function wkbPoint(lng, lat, { littleEndian = true, srid = 4326, type = 1 } = {}) {
  const hasSrid = srid !== null;
  const bytes = Buffer.alloc(hasSrid ? 25 : 21);
  const endianness = littleEndian ? 'LE' : 'BE';
  bytes[0] = Number(littleEndian);
  bytes[`writeUInt32${endianness}`](type + (hasSrid ? 0x20000000 : 0), 1);
  if (hasSrid) bytes[`writeUInt32${endianness}`](srid, 5);
  const offset = hasSrid ? 9 : 5;
  bytes[`writeDouble${endianness}`](lng, offset);
  bytes[`writeDouble${endianness}`](lat, offset + 8);
  return bytes.toString('hex');
}

const places = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    nombre: 'Lugar Alfa',
    descripcion: 'Un lugar alfa de prueba.',
    direccion: 'Avenida Alfa 1',
    ubicacion: wkbPoint(-86.855, 21.132, { srid: null }),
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

const invalidPlaces = [
  '0101',
  'g'.repeat(50),
  wkbPoint(-86.85, 21.13, { type: 2 }),
  wkbPoint(-86.85, 21.13, { srid: 3857 }),
  wkbPoint(NaN, 21.13),
  wkbPoint(-181, 21.13),
  wkbPoint(-86.85, 91),
].map((ubicacion, index) => ({
  ...places[0],
  id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  nombre: `Ubicación inválida ${index}`,
  ubicacion,
}));
const bigEndianPlace = {
  ...places[0],
  id: '33333333-3333-4333-8333-333333333333',
  nombre: 'Lugar Gamma',
  ubicacion: `\\x${wkbPoint(-86.86, 21.137, { littleEndian: false }).toUpperCase()}`,
};

// Fila con forma inválida: el servicio debe descartarla sin tumbar los pines válidos.
const malformedPlace = {
  ...places[0],
  id: '44444444-4444-4444-8444-444444444444',
  nombre: '',
  categorias: null,
};

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const browser = await chromium.launch({
  ...(executablePath ? { executablePath, args: ['--no-sandbox'] } : {}),
});
after(() => browser.close());

async function openPage(t, rows = places) {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.route('**/rest/v1/lugares?**', route => {
    const url = new URL(route.request().url());
    const idFilter = url.searchParams.get('id');
    const matching = idFilter?.startsWith('eq.')
      ? rows.filter(place => place.id === idFilter.slice(3))
      : rows;
    return route.fulfill({ json: matching });
  });
  return { page, errors };
}

const fulfillTile = route => route.fulfill({ contentType: 'image/png', body: TRANSPARENT_PNG });
const tiles = 'https://tile.openstreetmap.org/**';

test('filtra los pines del mapa por categoría', async t => {
  const { page, errors } = await openPage(t, [...places, bigEndianPlace]);
  await page.route(tiles, fulfillTile);

  await page.goto(`${PREVIEW_URL}/map`, { waitUntil: 'domcontentloaded' });
  const pins = page.locator('.leaflet-marker-icon[title^="Lugar "]');
  const pinTitles = () => pins.evaluateAll(items => items.map(pin => pin.title).sort());
  const chips = page.getByRole('group', { name: 'Filtrar lugares por categoría' }).getByRole('button');
  await page.locator('.leaflet-marker-icon[title="Lugar Gamma"]').waitFor();
  assert.deepEqual(await chips.allTextContents(), ['Todas', 'Cafetería', 'Restaurante']);
  assert.equal(await chips.filter({ hasText: 'Todas' }).getAttribute('aria-pressed'), 'true');

  const restaurant = chips.filter({ hasText: 'Restaurante' });
  await restaurant.click();
  await page.locator('.leaflet-marker-icon[title="Lugar Alfa"]').waitFor({ state: 'detached' });
  assert.deepEqual(await pinTitles(), ['Lugar Beta']);
  assert.equal(await restaurant.getAttribute('aria-pressed'), 'true');
  // La tarjeta pasa al único lugar visible.
  await page.getByRole('heading', { name: 'Lugar Beta' }).waitFor();

  // Volver a tocar el chip activo quita el filtro.
  await restaurant.click();
  await page.locator('.leaflet-marker-icon[title="Lugar Alfa"]').waitFor();
  assert.deepEqual(await pinTitles(), ['Lugar Alfa', 'Lugar Beta', 'Lugar Gamma']);
  assert.equal(await chips.filter({ hasText: 'Todas' }).getAttribute('aria-pressed'), 'true');

  await chips.filter({ hasText: 'Cafetería' }).press('Enter');
  await page.locator('.leaflet-marker-icon[title="Lugar Beta"]').waitFor({ state: 'detached' });
  assert.deepEqual(await pinTitles(), ['Lugar Alfa', 'Lugar Gamma']);
  assert.deepEqual(errors, []);
});

test('Mapa recupera el catálogo tras un HTTP 503 sin volver a abrir la ruta', async t => {
  const { page, errors } = await openPage(t);
  await page.route(tiles, fulfillTile);
  await page.route('**/rest/v1/lugares?**', route => route.fulfill({ status: 503, json: {} }), { times: 1 });

  await page.goto(`${PREVIEW_URL}/map`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('alert').filter({ hasText: 'No se pudieron cargar los lugares' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Ver ficha del comercio' }).isDisabled(), true);
  await page.getByRole('button', { name: 'Reintentar' }).click({ timeout: 3000 });
  await page.locator('.leaflet-marker-icon[title="Lugar Beta"]').click();
  await page.getByRole('heading', { name: 'Lugar Beta' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Ver ficha del comercio' }).isEnabled(), true);
  assert.deepEqual(errors, []);
});

test('conserva los pines válidos y abre la ficha del pin seleccionado', async t => {
  const { page, errors } = await openPage(t, [...invalidPlaces, malformedPlace, ...places, bigEndianPlace]);
  await page.route(tiles, fulfillTile);

  await page.goto(`${PREVIEW_URL}/map`, { waitUntil: 'domcontentloaded' });
  const validPins = page.locator('.leaflet-marker-icon[title^="Lugar "]');
  await page.locator('.leaflet-marker-icon[title="Lugar Beta"]').click();
  assert.deepEqual(await validPins.evaluateAll(pins => pins.map(pin => pin.title).sort()),
    ['Lugar Alfa', 'Lugar Beta', 'Lugar Gamma']);
  assert.equal(await page.locator('.leaflet-marker-icon[title^="Ubicación inválida"]').count(), 0);
  await page.getByRole('heading', { name: 'Lugar Beta' }).waitFor();
  await page.getByRole('button', { name: 'Ver ficha del comercio' }).click();
  await page.waitForURL(`**/places/${SELECTED_ID}`);
  await page.getByRole('heading', { name: 'Lugar Beta', level: 1 }).waitFor({ timeout: 5000 });
  await page.getByText('Un lugar beta de prueba.', { exact: true }).waitFor();
  await page.getByText('Calle Beta 123', { exact: true }).waitFor();
  const link = page.getByRole('link', { name: 'Cómo llegar en Google Maps' });
  const url = new URL(await link.getAttribute('href'));
  assert.equal(url.origin + url.pathname, 'https://www.google.com/maps/dir/');
  // Las coordenadas del catálogo tienen prioridad sobre la dirección escrita.
  assert.equal(url.searchParams.get('destination'), '21.138,-86.847');
  assert.equal(await link.getAttribute('target'), '_blank');
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/ficha-remota.png', fullPage: true });
  assert.deepEqual(errors, []);
});

test('sin coordenadas usa la dirección y sin ninguna deshabilita el CTA', async t => {
  const withoutPoint = { ...places[1], ubicacion: null };
  const withoutAddress = { ...places[0], ubicacion: null, direccion: '' };
  const { page, errors } = await openPage(t, [withoutPoint, withoutAddress]);

  await page.goto(`${PREVIEW_URL}/places/${withoutPoint.id}`);
  const link = page.getByRole('link', { name: 'Cómo llegar en Google Maps' });
  const url = new URL(await link.getAttribute('href'));
  assert.equal(url.searchParams.get('destination'), 'Lugar Beta, Calle Beta 123, Cancún, México');

  await page.goto(`${PREVIEW_URL}/places/${withoutAddress.id}`);
  await page.getByRole('heading', { name: 'Lugar Alfa', level: 1 }).waitFor();
  assert.ok(await page.getByRole('button', { name: 'Cómo llegar · Sin dirección' }).isDisabled());
  assert.deepEqual(errors, []);
});

test('IDs demo, inválidos o inexistentes muestran «Lugar no encontrado»', async t => {
  const { page, errors } = await openPage(t);
  for (const id of ['cafe-nomada', 'id-invalido', '99999999-9999-4999-8999-999999999999']) {
    await page.goto(`${PREVIEW_URL}/places/${id}`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Lugar no encontrado', level: 1 }).waitFor();
    assert.equal(await page.getByText(/ficha de ejemplo|reseñas|opiniones de la comunidad/i).count(), 0);
  }
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/ficha-404.png', fullPage: true });
  assert.deepEqual(errors, []);
});

test('muestra carga, error con Reintentar y luego la ficha', async t => {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  let releaseFirst;
  const firstRequest = new Promise(resolve => { releaseFirst = resolve; });
  let calls = 0;
  await page.route('**/rest/v1/lugares?**', async route => {
    calls += 1;
    if (calls === 1) {
      await firstRequest;
      return route.fulfill({ status: 500, json: { message: 'fallo' } });
    }
    return route.fulfill({ json: [places[1]] });
  });

  await page.goto(`${PREVIEW_URL}/places/${SELECTED_ID}`);
  await page.getByRole('status').filter({ hasText: 'Cargando lugar…' }).waitFor();
  // Un solo IonPage para toda la ficha: remontarlo repetiría la animación de entrada.
  const detailPage = await page.locator('.ion-page', { has: page.getByText('Cargando lugar…') }).last().elementHandle();
  const isSamePage = () => detailPage.evaluate(node => node.isConnected);
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/ficha-cargando.png', fullPage: true });
  releaseFirst();

  await page.getByRole('heading', { name: 'No se pudo cargar el lugar', level: 1 }).waitFor();
  await page.getByRole('alert').filter({ hasText: 'HTTP 500' }).waitFor();
  assert.ok(await isSamePage(), 'el estado de error debe reutilizar la misma página');
  assert.ok(await detailPage.evaluate(node => node.textContent.includes('No se pudo cargar el lugar')));
  await page.screenshot({ path: 'artifacts/ficha-error.png', fullPage: true });
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await page.getByRole('heading', { name: 'Lugar Beta', level: 1 }).waitFor();
  assert.ok(await isSamePage(), 'la ficha debe montarse dentro de la misma página');
  assert.ok(await detailPage.evaluate(node => node.querySelector('h1')?.textContent === 'Lugar Beta'));
  assert.equal(calls, 2);
  assert.deepEqual(errors, []);
});

test('avisa si falla el fondo del mapa y permite seguir usando los pines', async t => {
  const { page, errors } = await openPage(t);
  let tilesAvailable = false;
  await page.route(tiles, route => tilesAvailable ? fulfillTile(route) : route.abort());

  await page.goto(`${PREVIEW_URL}/map`);
  const warning = page.getByRole('status').filter({ hasText: 'No se pudo cargar parte del fondo del mapa' });
  await warning.waitFor();
  await page.locator('.leaflet-marker-icon[title="Lugar Beta"]').click();
  await page.getByRole('heading', { name: 'Lugar Beta', level: 3 }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Ver ficha del comercio' }).isEnabled(), true);

  tilesAvailable = true;
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.locator('img.leaflet-tile-loaded').first().waitFor();
  await warning.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Ver ficha del comercio' }).click();
  await page.waitForURL(`**/places/${SELECTED_ID}`);
  await page.getByRole('heading', { name: 'Lugar Beta', level: 1 }).waitFor();
  assert.deepEqual(errors, []);
});

test('muestra portada primero, elimina duplicados y navega fotos reales con fallback', async t => {
  const photos = [
    { id: '2', ruta_storage: 'beta-2.png', es_portada: false, orden: 0 },
    { id: '1', ruta_storage: 'beta-1.png', es_portada: true, orden: 5 },
    { id: '3', ruta_storage: 'beta-2.png', es_portada: false, orden: 1 },
    { id: '4', ruta_storage: '../invalida.png', es_portada: false, orden: 2 },
  ];
  const { page, errors } = await openPage(t, [places[0], { ...places[1], imagenes_lugar: photos }]);
  await page.route('**/storage/v1/object/public/imagenes-lugares/**', route =>
    route.request().url().endsWith('beta-1.png') ? fulfillTile(route) : route.abort());
  await page.goto(`${PREVIEW_URL}/places/${SELECTED_ID}`);
  const gallery = page.getByRole('region', { name: 'Galería de Lugar Beta' });
  await gallery.getByText('1 de 2', { exact: true }).waitFor();
  const cover = gallery.locator('img[data-ready="true"]').first();
  await cover.waitFor();
  assert.ok((await cover.getAttribute('src')).endsWith('/beta-1.png'));
  assert.ok(await cover.evaluate(img => img.naturalWidth > 0));
  assert.equal(await gallery.getByRole('button', { name: 'Foto anterior' }).isDisabled(), true);
  await gallery.getByRole('button', { name: 'Foto siguiente' }).click();
  await gallery.getByText('2 de 2', { exact: true }).waitFor();
  await gallery.locator('[aria-hidden="false"]').getByText('Fotografía no disponible', { exact: true }).waitFor();
  assert.equal(await gallery.getByRole('button', { name: 'Foto siguiente' }).isDisabled(), true);
  await gallery.getByRole('button', { name: 'Foto anterior' }).click();
  await gallery.getByText('1 de 2', { exact: true }).waitFor();
  await mkdir('artifacts', { recursive: true });
  await gallery.screenshot({ path: 'artifacts/carrusel-tovar-movil.png' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await gallery.screenshot({ path: 'artifacts/carrusel-tovar-escritorio.png' });
  assert.deepEqual(errors, []);
});

test('una ficha sin fotografías muestra un estado vacío sin controles ficticios', async t => {
  const { page, errors } = await openPage(t);
  await page.goto(`${PREVIEW_URL}/places/${SELECTED_ID}`);
  const gallery = page.getByRole('region', { name: 'Galería de Lugar Beta' });
  await gallery.getByText('Fotografía no disponible', { exact: true }).waitFor();
  assert.equal(await gallery.locator('img').count(), 0);
  assert.equal(await gallery.getByRole('button').count(), 0);
  assert.deepEqual(errors, []);
});
