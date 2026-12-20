import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { after, test } from 'node:test';
import { chromium } from 'playwright';

// ¿Qué plan? (/plan) contra respuestas simuladas: búsqueda híbrida, respaldo V2 y Sorpréndeme.
// No consume la cuota global de la Edge Function ni depende de nombres del catálogo real.
const PREVIEW_URL = 'http://127.0.0.1:4173';
const PREFERENCES_KEY = 'queplan-plan-preferences-v2';
const DEFAULT_PREFERENCES = {
  audience: 'residente',
  company: 'pareja',
  intention: 'comer-conversar',
  maxBudget: 500,
};

function catalogPlace(index, overrides = {}) {
  return {
    id: `${index}${index}${index}${index}${index}${index}${index}${index}-0000-4000-8000-00000000000${index}`,
    nombre: `Lugar ${index}`,
    descripcion: 'Lugar de prueba.',
    direccion: 'Cancún, Q. Roo',
    precio_min_mxn: 100,
    precio_max_mxn: 150 + index * 40,
    duracion_minutos: 60,
    horarios_texto: null,
    publico_objetivo: 'ambos',
    categorias: ['Cafeterías'],
    etiquetas: ['Comer y conversar', 'Pareja'],
    latitud: 21.3,
    longitud: -86.85,
    portada_ruta: `lugar-${index}.png`,
    imagenes_rutas: [`lugar-${index}.png`],
    categorias_slugs: ['cafeterias'],
    etiquetas_slugs: ['comer-conversar', 'pareja'],
    ...overrides,
  };
}

// Cinco coincidencias: tres recomendaciones y dos candidatos para «Sorpréndeme».
// Solo el último menciona «playa», para comprobar el orden del respaldo con texto.
const places = [1, 2, 3, 4, 5].map(index => catalogPlace(index,
  index === 5
    ? { descripcion: 'Frente a la playa, ideal para conversar.', latitud: 21.16, longitud: -86.85 }
    : {}));
const LOCAL_NAMES = ['Café Nómada', 'Rincón del Sol', 'Mirador de los Sueños', 'Jardín del Mar', 'Sendero Escondido'];

/** Mismos filtros que `buscar_lugares_v2`. */
function filterLikeV2(filters) {
  const hasBudget = filters.minBudget != null || filters.maxBudget != null;
  return places.filter(place =>
    (!filters.category || place.categorias_slugs.includes(filters.category))
    && (!filters.company || place.etiquetas_slugs.includes(filters.company))
    && (!filters.intention || place.etiquetas_slugs.includes(filters.intention))
    && (!filters.audience || ['ambos', filters.audience].includes(place.publico_objetivo))
    && (!hasBudget || ((filters.minBudget == null || place.precio_max_mxn >= filters.minBudget)
      && (filters.maxBudget == null || place.precio_max_mxn <= filters.maxBudget))));
}

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
after(() => browser.close());

/** `hybrid`: 'ok' | 'quota' | 'fail'. */
async function openPlan(t, { preferences = DEFAULT_PREFERENCES, hybrid = 'ok', failCatalog = false, pending, geolocation, onlyPlaces, offline = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  t.after(() => page.close());
  page.setDefaultTimeout(8000);
  const errors = [];
  const hybridRequests = [];
  const catalogRequests = [];
  const state = { hybrid, failCatalog };
  page.on('pageerror', error => errors.push(error.message));

  await page.addInitScript(([key, value]) => localStorage.setItem(key, value),
    [PREFERENCES_KEY, JSON.stringify(preferences)]);
  if (offline) {
    // La app arranca sin red sin cortar la red real de Playwright; luego se
    // cambia `__qpOnline` sin disparar el evento `online` para probar Reintentar.
    await page.addInitScript(() => {
      window.__qpOnline = false;
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => window.__qpOnline });
    });
  }
  if (geolocation) {
    await page.addInitScript(({ latitude, longitude }) => {
      navigator.geolocation.getCurrentPosition = success => setTimeout(() => success({
        coords: { latitude, longitude, accuracy: 25 },
        timestamp: Date.now(),
      }), 0);
    }, geolocation);
  }

  await page.route('**/functions/v1/buscar-lugares-hibrido', route => {
    const body = route.request().postDataJSON();
    hybridRequests.push(body);
    if (pending === 'hybrid') return;
    if (state.hybrid === 'quota') return route.fulfill({ status: 429, json: { error: 'quota' } });
    if (state.hybrid === 'fail') return route.fulfill({ status: 503, json: { error: 'service_unavailable' } });
    const resultados = filterLikeV2(body).slice(0, Math.min(body.limit, onlyPlaces ?? Infinity)).map(place => ({
      ...place,
      similitud: 0.8,
      score: 0.7,
      razones: [`Razón híbrida de ${place.nombre}`],
    }));
    return route.fulfill({
      json: { modo: resultados.length ? 'hibrido' : 'vacio', motivo_fallback: null, version_ranking: 2, resultados },
    });
  });
  await page.route('**/rest/v1/rpc/buscar_lugares_v2', route => {
    const body = route.request().postDataJSON();
    catalogRequests.push(body);
    if (pending === 'catalog') return;
    if (state.failCatalog) return route.fulfill({ status: 503, json: { message: 'caído' } });
    return route.fulfill({
      json: filterLikeV2({
        category: body.p_categoria_slug,
        company: body.p_compania_slug,
        intention: body.p_intencion_slug,
        audience: body.p_publico_objetivo,
        minBudget: body.p_presupuesto_min,
        maxBudget: body.p_presupuesto_max,
      }).slice(0, onlyPlaces ?? Infinity),
    });
  });

  await page.route('**/storage/v1/object/public/imagenes-lugares/**', route =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aG1sAAAAASUVORK5CYII=', 'base64') }));
  if (pending) await page.clock.install();
  const available = pending && page.waitForResponse(response => response.url().endsWith(
    pending === 'hybrid' ? '/buscar_lugares_v2' : '/buscar-lugares-hibrido',
  ));
  await page.goto(`${PREVIEW_URL}/plan`, { waitUntil: 'domcontentloaded' });
  if (available) await available;
  return { page, errors, hybridRequests, catalogRequests, state };
}

const activePage = page => page.locator('ion-router-outlet .ion-page:not(.ion-page-hidden)');
const surpriseName = page => activePage(page).locator('[aria-labelledby="surprise-title"] h3');

async function assertNoLocalData(page) {
  for (const name of LOCAL_NAMES) {
    assert.equal(await page.getByText(name, { exact: true }).count(), 0, name);
  }
}

test('Plan muestra recomendaciones híbridas con las preferencias de Perfil', async t => {
  const { page, errors, hybridRequests, catalogRequests } = await openPlan(t);
  await page.getByText('3 recomendación(es) según tu contexto').waitFor();

  assert.equal(hybridRequests.length, 1);
  assert.deepEqual(hybridRequests[0], {
    audience: 'residente',
    company: 'pareja',
    intention: 'comer-conversar',
    maxBudget: 500,
    limit: 50,
    rankingVersion: 2,
  });
  assert.equal(catalogRequests.length, 1);
  assert.equal(catalogRequests[0].p_presupuesto_min, null);
  assert.equal(catalogRequests[0].p_presupuesto_max, 500);
  for (const label of ['Comer y conversar', 'Pareja', 'Residente', 'Hasta $500']) {
    await activePage(page).locator('ul li', { hasText: label }).first().waitFor();
  }

  for (const place of places.slice(0, 3)) {
    await page.getByText(`Razón híbrida de ${place.nombre}`).waitFor();
    assert.equal(
      await page.getByRole('link', { name: `Ver ficha de ${place.nombre}` }).getAttribute('href'),
      `/places/${place.id}`,
    );
  }
  await assertNoLocalData(page);

  // Sorpréndeme elige fuera de las recomendaciones y no repite al barajar.
  const first = await surpriseName(page).textContent();
  assert.ok(['Lugar 4', 'Lugar 5'].includes(first), first);
  const firstPhoto = activePage(page).getByRole('img', { name: `Fotografía de ${first}`, exact: true });
  await firstPhoto.waitFor();
  assert.ok((await firstPhoto.getAttribute('src')).endsWith(places.find(place => place.nombre === first).portada_ruta));
  await page.getByRole('button', { name: 'Sorpréndeme otra vez' }).click();
  const second = await surpriseName(page).textContent();
  assert.ok(['Lugar 4', 'Lugar 5'].includes(second), second);
  assert.notEqual(second, first);
  const secondPhoto = activePage(page).getByRole('img', { name: `Fotografía de ${second}`, exact: true });
  await secondPhoto.waitFor();
  assert.ok((await secondPhoto.getAttribute('src')).endsWith(places.find(place => place.nombre === second).portada_ruta));

  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/plan-hibrido.png', fullPage: true });
  assert.deepEqual(errors, []);
});

test('Sin cuota híbrida, Plan usa el catálogo V2 con motivos verificables', async t => {
  const { page, hybridRequests } = await openPlan(t, { hybrid: 'quota' });
  await page.getByText('3 opción(es) del catálogo, sin similitud vectorial').waitFor();
  await page.getByText('La búsqueda vectorial no está disponible', { exact: false }).waitFor();
  assert.equal(hybridRequests.length, 1);
  assert.equal(await page.getByText('Encaja con tu intención: comer y conversar.').count(), 3);
  assert.equal(await page.getByText('Adecuado para ir con compañía: pareja.').count(), 3);
  await page.getByText(`Precio estimado 100–190 MXN por persona, dentro de tu presupuesto.`).waitFor();
  await assertNoLocalData(page);
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/plan-respaldo-v2.png', fullPage: true });
});

test('Plan muestra la respuesta disponible cuando la otra consulta se queda pendiente', async t => {
  for (const [pending, expected] of [
    ['hybrid', '3 opción(es) del catálogo, sin similitud vectorial'],
    ['catalog', '3 recomendación(es) según tu contexto'],
  ]) {
    const { page, hybridRequests, catalogRequests } = await openPlan(t, { pending });
    await page.getByText('Buscando lugares para tu plan…').waitFor();
    await page.clock.fastForward(11_000);
    await page.getByText(expected, { exact: true }).waitFor({ timeout: 3000 });
    assert.equal(hybridRequests.length, 1);
    assert.equal(catalogRequests.length, 1);
  }
});

test('Si fallan híbrida y catálogo hay alerta y Reintentar recupera', async t => {
  const { page, state } = await openPlan(t, { hybrid: 'fail', failCatalog: true });
  await page.getByRole('alert').filter({ hasText: 'No pudimos cargar tus recomendaciones.' }).waitFor();
  assert.equal(await surpriseName(page).count(), 0);
  state.hybrid = 'ok';
  state.failCatalog = false;
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await page.getByText('3 recomendación(es) según tu contexto').waitFor();
});

test('Reintentar relee la conexión aunque no llegue el evento online', async t => {
  const { page, hybridRequests } = await openPlan(t, { offline: true });
  await page.getByRole('alert').filter({ hasText: 'Sin conexión.' }).waitFor();
  assert.equal(hybridRequests.length, 0);
  await page.evaluate(() => { window.__qpOnline = true; });
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await page.getByText('3 recomendación(es) según tu contexto').waitFor();
  assert.equal(hybridRequests.length, 1);
});

test('El aviso acompaña las dos transiciones de conexión sin consultar', async t => {
  const { page, hybridRequests, catalogRequests } = await openPlan(t, { offline: true });
  const alert = page.getByRole('alert');
  await alert.filter({ hasText: 'Sin conexión.' }).waitFor();
  await page.evaluate(() => {
    window.__qpOnline = true;
    window.dispatchEvent(new Event('online'));
  });
  await alert.filter({ hasText: 'Conexión restablecida.' }).waitFor();
  assert.equal(hybridRequests.length, 0, 'reconectar no debe consultar solo');
  assert.equal(catalogRequests.length, 0);
  // Si la red se cae otra vez, el aviso de «conexión restablecida» no puede quedar
  // invitando a reintentar: vuelve al mensaje de sin conexión y tampoco consulta.
  await page.evaluate(() => {
    window.__qpOnline = false;
    window.dispatchEvent(new Event('offline'));
  });
  await alert.filter({ hasText: 'Sin conexión.' }).waitFor();
  assert.equal(await alert.filter({ hasText: 'Conexión restablecida.' }).count(), 0);
  assert.equal(hybridRequests.length, 0);
  assert.equal(catalogRequests.length, 0);
});

test('Contexto sin lugares muestra vacío y permite editar preferencias', async t => {
  const { page, hybridRequests } = await openPlan(t, {
    preferences: { ...DEFAULT_PREFERENCES, company: 'familia' },
  });
  await page.getByText('No hay lugares para tu contexto todavía.', { exact: false }).waitFor();
  assert.equal(hybridRequests[0].company, 'familia');
  assert.equal(await surpriseName(page).count(), 0);
  await page.getByRole('button', { name: 'Editar preferencias' }).click();
  await page.waitForURL('**/profile');
});

test('Volver a la pestaña sin cambiar preferencias no repite la búsqueda híbrida', async t => {
  const { page, hybridRequests } = await openPlan(t);
  await page.getByText('3 recomendación(es) según tu contexto').waitFor();
  await page.locator('ion-tab-button[tab="explore"]').click();
  await page.waitForURL('**/explore');
  await page.locator('ion-tab-button[tab="plan"]').click();
  await page.waitForURL('**/plan');
  await page.getByText('3 recomendación(es) según tu contexto').waitFor();
  assert.equal(hybridRequests.length, 1);
});

test('Sin filtros guardados la búsqueda va sin filtros y el resumen lo indica', async t => {
  const { page, hybridRequests, catalogRequests } = await openPlan(t, { preferences: {} });
  await page.getByText('3 recomendación(es) según tu contexto').waitFor();
  await page.getByText('Sin filtros: todo el catálogo').waitFor();
  assert.deepEqual(hybridRequests[0], { limit: 50, rankingVersion: 2 });
  for (const param of ['p_categoria_slug', 'p_compania_slug', 'p_intencion_slug', 'p_publico_objetivo',
    'p_presupuesto_min', 'p_presupuesto_max']) {
    assert.equal(catalogRequests[0][param], null, param);
  }
  await activePage(page).getByText('Elegida al azar del catálogo.').waitFor();
});

test('El texto libre va a la híbrida y en el respaldo V2 sube el lugar que lo menciona', async t => {
  const { page, hybridRequests, catalogRequests } = await openPlan(t, {
    preferences: { ...DEFAULT_PREFERENCES, category: 'cafeterias', query: 'playa' },
    hybrid: 'quota',
  });
  await page.getByText('3 opción(es) del catálogo, sin similitud vectorial').waitFor();
  assert.equal(hybridRequests[0].query, 'playa');
  assert.equal(hybridRequests[0].category, 'cafeterias');
  assert.equal(catalogRequests[0].p_categoria_slug, 'cafeterias');
  // V2 no filtra por texto: el pool conserva los cinco lugares y el que menciona «playa» va primero.
  const names = await activePage(page).locator('[aria-label="Resultados de recomendaciones"] h3').allTextContents();
  assert.deepEqual(names, ['Lugar 5', 'Lugar 1', 'Lugar 2']);
  await page.getByText('Menciona «playa» en su ficha.').waitFor();
  await activePage(page).locator('ul li', { hasText: '“playa”' }).waitFor();
});

const recommendationNames = page =>
  activePage(page).locator('[aria-label="Resultados de recomendaciones"] h3').allTextContents();
const settle = page => page.waitForFunction(() => {
  const section = document.querySelector('section[aria-label="Resultados de recomendaciones"]');
  return section && section.querySelectorAll('h3').length > 0;
});

test('Activar o quitar la ubicación reordena en local sin volver a consultar', async t => {
  const { page, errors, hybridRequests, catalogRequests } = await openPlan(t, {
    geolocation: { latitude: 21.16, longitude: -86.85 },
  });
  await page.getByText('3 recomendación(es) según tu contexto').waitFor();
  assert.deepEqual(await recommendationNames(page), ['Lugar 1', 'Lugar 2', 'Lugar 3']);
  assert.equal(hybridRequests[0].limit, 50);
  assert.equal(hybridRequests.length, 1);
  assert.equal(catalogRequests.length, 1);

  await activePage(page).getByRole('button', { name: 'Priorizar lugares cercanos' }).click();
  await page.getByText(/Cercanía activada/).waitFor();
  await settle(page);
  assert.deepEqual(await recommendationNames(page), ['Lugar 5', 'Lugar 1', 'Lugar 2']);
  assert.equal(hybridRequests.length, 1, 'activar GPS no debe gastar otra consulta híbrida');
  assert.equal(catalogRequests.length, 1);

  await activePage(page).getByRole('button', { name: 'No usar ubicación' }).click();
  await page.getByText(/Opcional\. Tu ubicación no se guarda/).waitFor();
  await settle(page);
  assert.deepEqual(await recommendationNames(page), ['Lugar 1', 'Lugar 2', 'Lugar 3']);
  assert.equal(hybridRequests.length, 1, 'quitar GPS tampoco debe repetir la consulta');
  assert.equal(catalogRequests.length, 1);
  assert.deepEqual(errors, []);
});

test('Sorpréndeme no muestra una recomendación cuando no hay candidatos fuera del top tres', async t => {
  const { page } = await openPlan(t, { onlyPlaces: 3 });
  await page.getByText('3 recomendación(es) según tu contexto').waitFor();
  assert.deepEqual(await recommendationNames(page), ['Lugar 1', 'Lugar 2', 'Lugar 3']);
  assert.equal(await surpriseName(page).count(), 0);
});

test('Sorpréndeme desactiva «Sorpréndeme otra vez» si no hay otra alternativa fuera de recomendaciones', async t => {
  const { page, errors } = await openPlan(t, { onlyPlaces: 4 });
  await page.getByText('3 recomendación(es) según tu contexto').waitFor();
  assert.equal(await surpriseName(page).textContent(), 'Lugar 4');
  assert.equal(await page.getByRole('button', { name: 'Sorpréndeme otra vez' }).isDisabled(), true);
  assert.deepEqual(errors, []);
});

test('Si falla V2, Sorpréndeme usa los candidatos híbridos fuera de las recomendaciones', async t => {
  const { page } = await openPlan(t, { failCatalog: true });
  await page.getByText('3 recomendación(es) según tu contexto').waitFor();
  const surprise = await surpriseName(page).textContent();
  assert.ok(['Lugar 4', 'Lugar 5'].includes(surprise), surprise);
});
