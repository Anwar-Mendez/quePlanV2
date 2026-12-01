import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { after, test } from 'node:test';
import { chromium } from 'playwright';

// Home (/explore) contra respuestas simuladas de Supabase: no depende de nombres del catálogo real.
const PREVIEW_URL = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const TRANSPARENT_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

function catalogPlace(overrides) {
  return {
    descripcion: 'Lugar de prueba.',
    direccion: 'Cancún, Q. Roo',
    precio_min_mxn: 100,
    precio_max_mxn: 200,
    duracion_minutos: 60,
    horarios_texto: null,
    publico_objetivo: 'ambos',
    categorias: ['Cafeterías'],
    etiquetas: [],
    latitud: 21.16,
    longitud: -86.85,
    portada_ruta: null,
    imagenes_rutas: [],
    categorias_slugs: ['cafeterias'],
    etiquetas_slugs: [],
    ...overrides,
  };
}

const places = [
  catalogPlace({
    id: '11111111-1111-4111-8111-111111111111',
    nombre: 'Café Alfa',
    portada_ruta: 'alfa/portada.png',
    imagenes_rutas: ['alfa/portada.png'],
  }),
  catalogPlace({
    id: '22222222-2222-4222-8222-222222222222',
    nombre: 'Playa Beta',
    descripcion: 'Arena blanca y mar turquesa.',
    precio_min_mxn: 0,
    precio_max_mxn: 0,
    categorias: ['Playas'],
    categorias_slugs: ['playas'],
  }),
  catalogPlace({
    id: '33333333-3333-4333-8333-333333333333',
    nombre: 'Restaurante Gamma',
    precio_min_mxn: 300,
    precio_max_mxn: 800,
    categorias: ['Restaurantes'],
    categorias_slugs: ['restaurantes'],
  }),
];

/** Aplica en el mock los mismos filtros que `buscar_lugares_v2` usa en Home. */
function filterLikeV2(body) {
  return places.filter(place =>
    (!body.p_categoria_slug || place.categorias_slugs.includes(body.p_categoria_slug))
    && (body.p_presupuesto_max === null || place.precio_max_mxn <= body.p_presupuesto_max));
}

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
after(() => browser.close());

async function openHome(t, { failCatalog = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  t.after(() => page.close());
  page.setDefaultTimeout(8000);
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  const state = { failCatalog };

  await page.route('**/rest/v1/rpc/buscar_lugares_v2', route => {
    const body = route.request().postDataJSON();
    requests.push(body);
    if (state.failCatalog) return route.fulfill({ status: 503, json: { message: 'caído' } });
    return route.fulfill({ json: filterLikeV2(body) });
  });
  await page.route('**/rest/v1/lugares?**', route => {
    const id = new URL(route.request().url()).searchParams.get('id')?.slice(3);
    const place = places.find(item => item.id === id);
    return route.fulfill({
      json: place ? [{
        id: place.id, nombre: place.nombre, descripcion: place.descripcion, direccion: place.direccion,
        precio_min_mxn: place.precio_min_mxn, precio_max_mxn: place.precio_max_mxn,
        duracion_minutos: place.duracion_minutos, horarios_texto: null, publico_objetivo: 'ambos',
        categorias: place.categorias.map(nombre => ({ nombre })), imagenes_lugar: [],
      }] : [],
    });
  });
  await page.route('**/storage/v1/object/public/imagenes-lugares/**',
    route => route.fulfill({ contentType: 'image/png', body: TRANSPARENT_PNG }));

  await page.goto(`${PREVIEW_URL}/explore`, { waitUntil: 'domcontentloaded' });
  return { page, errors, requests, state };
}

const cards = page => page.locator('ion-router-outlet .ion-page:not(.ion-page-hidden) article');

async function chooseOption(page, selectLabel, optionLabel) {
  await page.getByLabel(selectLabel, { exact: true }).click();
  const popover = page.locator('ion-popover');
  await popover.getByText(optionLabel, { exact: true }).click();
  await popover.waitFor({ state: 'detached' });
}

test('Home muestra lugares reales del catálogo, sin datos de ejemplo', async t => {
  const { page, errors, requests } = await openHome(t);
  await page.getByRole('heading', { name: 'Café Alfa', exact: true }).waitFor();
  assert.equal(await cards(page).count(), places.length);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].p_categoria_slug, null);
  assert.equal(requests[0].p_presupuesto_max, null);
  assert.equal(await page.getByText('Datos de ejemplo').count(), 0);
  assert.equal(await page.getByText('(DEMO)', { exact: false }).count(), 0);
  assert.equal(await page.getByText('Café Nómada', { exact: true }).count(), 0);
  for (const place of places) {
    assert.equal(
      await page.getByRole('link', { name: `Ver ficha de ${place.nombre}` }).getAttribute('href'),
      `/places/${place.id}`,
    );
  }
  const cover = cards(page).filter({ hasText: 'Café Alfa' }).locator('img');
  assert.ok(decodeURIComponent(await cover.getAttribute('src')).endsWith('alfa/portada.png'));
  await page.getByText(`${places.length} lugares`, { exact: true }).waitFor();
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/home-catalogo-real.png', fullPage: true });
  assert.deepEqual(errors, []);
});

test('La búsqueda filtra en local sin repetir la consulta', async t => {
  const { page, requests } = await openHome(t);
  await page.getByRole('heading', { name: 'Café Alfa', exact: true }).waitFor();
  await page.locator('ion-searchbar input').fill('turquesa');
  await page.getByText('1 lugar', { exact: true }).waitFor();
  assert.equal(await cards(page).count(), 1);
  await page.getByRole('heading', { name: 'Playa Beta', exact: true }).waitFor();
  await page.locator('ion-searchbar input').fill('zzz');
  await page.getByText('No encontramos lugares para «zzz».').waitFor();
  assert.equal(requests.length, 1);
});

test('Categoría y presupuesto consultan V2 con sus filtros', async t => {
  const { page, requests } = await openHome(t);
  await page.getByRole('heading', { name: 'Café Alfa', exact: true }).waitFor();

  await chooseOption(page, 'Filtrar por categoría', 'Playas');
  await page.getByText('1 lugar', { exact: true }).waitFor();
  assert.equal(requests.at(-1).p_categoria_slug, 'playas');
  await page.getByRole('heading', { name: 'Playa Beta', exact: true }).waitFor();

  await chooseOption(page, 'Filtrar por categoría', 'Categoría');
  await chooseOption(page, 'Filtrar por presupuesto máximo por persona', 'Hasta $500');
  await page.getByText('2 lugares', { exact: true }).waitFor();
  assert.equal(requests.at(-1).p_categoria_slug, null);
  assert.equal(requests.at(-1).p_presupuesto_max, 500);
  await page.getByText('Solo se muestran lugares con precio registrado', { exact: false }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Restaurante Gamma', exact: true }).count(), 0);

  await chooseOption(page, 'Filtrar por categoría', 'Restaurantes');
  await page.getByText('No hay lugares para estos filtros.').waitFor();
  await page.getByRole('button', { name: 'Quitar filtros' }).click();
  await page.getByText(`${places.length} lugares`, { exact: true }).waitFor();
});

test('Error de red muestra alerta y Reintentar recupera el catálogo', async t => {
  const { page, state } = await openHome(t, { failCatalog: true });
  await page.getByRole('alert').filter({ hasText: 'No pudimos cargar los lugares.' }).waitFor();
  assert.equal(await cards(page).count(), 0);
  state.failCatalog = false;
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await page.getByRole('heading', { name: 'Café Alfa', exact: true }).waitFor();
});

test('La ficha remota abre desde Home y Volver regresa a Explorar', async t => {
  const { page, errors } = await openHome(t);
  await page.getByRole('link', { name: 'Ver ficha de Playa Beta' }).click();
  await page.waitForURL(`**/places/${places[1].id}`);
  await page.getByRole('heading', { level: 1, name: 'Playa Beta' }).waitFor();
  await page.getByRole('button', { name: 'Volver', exact: true }).click();
  await page.waitForURL('**/explore');
  await page.getByRole('heading', { name: 'Café Alfa', exact: true }).waitFor();
  assert.deepEqual(errors, []);
});

test('sin conexión reabre catálogo y ficha consultados, aísla filtros y descarta copias vencidas', async t => {
  const { page } = await openHome(t);
  const { nombre, id } = places[1];
  const heading = page.getByRole('heading', { name: nombre, exact: true });
  const saved = page.getByRole('status').filter({ hasText: 'Datos guardados' });
  await heading.waitFor();
  await page.getByRole('link', { name: `Ver ficha de ${nombre}` }).click();
  await page.getByRole('heading', { name: nombre, level: 1 }).waitFor();
  await page.route('**/rest/v1/**', route => route.abort('internetdisconnected'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await saved.waitFor();
  await heading.waitFor();
  await page.goto(`${PREVIEW_URL}/places/${places[0].id}`);
  await page.getByRole('alert').filter({ hasText: 'sin una copia guardada' }).waitFor();
  await page.goto(`${PREVIEW_URL}/explore`);
  await saved.waitFor();
  assert.equal(await cards(page).count(), places.length);
  await chooseOption(page, 'Filtrar por categoría', 'Playas');
  await page.getByRole('alert').filter({ hasText: 'sin una copia guardada' }).waitFor();
  assert.equal(await cards(page).count(), 0);

  await page.clock.setFixedTime(new Date(Date.now() + 25 * 60 * 60 * 1000));
  for (const path of ['/explore', `/places/${id}`]) {
    await page.goto(`${PREVIEW_URL}${path}`);
    await page.getByRole('alert').filter({ hasText: 'sin una copia guardada' }).waitFor();
    assert.equal(await heading.count(), 0);
  }
});
