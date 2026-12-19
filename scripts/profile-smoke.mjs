import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { after, test } from 'node:test';
import { chromium } from 'playwright';

// Perfil (/profile): filtros opcionales iguales a Inicio y texto libre para la búsqueda híbrida.
// Simula Supabase y la Edge Function para no consumir cuota al navegar a /plan.
const PREVIEW_URL = 'http://127.0.0.1:4173';
const PREFERENCES_KEY = 'queplan-plan-preferences-v2';
const LEGACY_KEY = 'queplan-plan-preferences';
const GROUPS = ['Categoría', '¿Qué te gustaría hacer?', '¿Con quién vas?', 'Tu perfil', 'Presupuesto máximo por persona'];

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
after(() => browser.close());

async function openProfile(t, { storage = {}, dark = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  t.after(() => page.close());
  page.setDefaultTimeout(8000);
  const errors = [];
  const hybridRequests = [];
  page.on('pageerror', error => errors.push(error.message));

  // Solo siembra en la primera carga, para no pisar lo que guarde la propia prueba.
  await page.addInitScript(([entries, isDark]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.clear();
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    if (isDark) localStorage.setItem('queplan-theme', 'dark');
  }, [storage, dark]);

  await page.route('**/functions/v1/buscar-lugares-hibrido', route => {
    hybridRequests.push(route.request().postDataJSON());
    return route.fulfill({ json: { modo: 'vacio', motivo_fallback: null, version_ranking: 2, resultados: [] } });
  });
  await page.route('**/rest/v1/rpc/buscar_lugares_v2', route => route.fulfill({ json: [] }));

  await page.goto(`${PREVIEW_URL}/profile`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: /¿Qué plan/ }).waitFor();
  return { page, errors, hybridRequests };
}

const profile = page => page.locator('ion-router-outlet .ion-page:not(.ion-page-hidden)');
const option = (page, name) => profile(page).getByRole('button', { name, exact: true });
const clearButton = page => page.locator('ion-button', { hasText: 'Limpiar' });
const queryInput = page => profile(page).locator('ion-input input');
const stored = page => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), PREFERENCES_KEY);

async function statusOf(page, legend) {
  return (await profile(page).locator('fieldset', { hasText: legend }).locator('legend span').nth(1).textContent()).trim();
}

test('Sin preferencias todo es opcional: grupos en «Cualquiera» y Limpiar deshabilitado', async t => {
  const { page, errors } = await openProfile(t);
  for (const legend of GROUPS) assert.equal(await statusOf(page, legend), 'Cualquiera', legend);
  await page.getByText('Sin filtros: todo el catálogo').waitFor();
  assert.equal(await clearButton(page).evaluate(element => element.disabled), true);
  for (const name of ['Cafeterías', 'Crear y aprender', 'Familia', 'Visitante', 'Hasta $1,000']) {
    assert.equal(await option(page, name).getAttribute('aria-pressed'), 'false', name);
  }
  assert.deepEqual(errors, []);
});

test('Tocar una opción la elige y tocarla otra vez la quita', async t => {
  const { page } = await openProfile(t);
  await option(page, 'Playas').click();
  assert.equal(await option(page, 'Playas').getAttribute('aria-pressed'), 'true');
  assert.equal(await statusOf(page, 'Categoría'), 'Playas');
  await page.getByText('1 filtro elegido').waitFor();

  await option(page, 'Restaurantes').click();
  assert.equal(await option(page, 'Playas').getAttribute('aria-pressed'), 'false');
  assert.equal(await statusOf(page, 'Categoría'), 'Restaurantes');

  await option(page, 'Restaurantes').click();
  assert.equal(await statusOf(page, 'Categoría'), 'Cualquiera');
  await page.getByText('Sin filtros: todo el catálogo').waitFor();
});

test('Las ideas rellenan el texto sin repetirse y Limpiar borra filtros y texto', async t => {
  const { page } = await openProfile(t);
  await profile(page).getByRole('button', { name: 'Añadir «playa» a tu búsqueda' }).click();
  assert.equal(await queryInput(page).inputValue(), 'playa');
  await profile(page).getByRole('button', { name: 'Añadir «atardecer» a tu búsqueda' }).click();
  await profile(page).getByRole('button', { name: 'Añadir «playa» a tu búsqueda' }).click();
  assert.equal(await queryInput(page).inputValue(), 'playa, atardecer');

  await option(page, 'Pareja').click();
  await page.getByText('1 filtro + texto elegidos').waitFor();
  assert.equal(await clearButton(page).evaluate(element => element.disabled), false);
  await clearButton(page).click();
  assert.equal(await queryInput(page).inputValue(), '');
  assert.equal(await statusOf(page, '¿Con quién vas?'), 'Cualquiera');
  await page.getByText('Sin filtros: todo el catálogo').waitFor();
  assert.deepEqual(await stored(page), {}, 'Limpiar debe borrar también las preferencias guardadas');
});

test('Limpiar sigue disponible si vaciar el texto deja preferencias guardadas', async t => {
  const { page } = await openProfile(t, {
    storage: { [PREFERENCES_KEY]: JSON.stringify({ query: 'playa al atardecer' }) },
  });
  assert.equal(await queryInput(page).inputValue(), 'playa al atardecer');
  await queryInput(page).fill('');
  await page.getByText('Sin filtros: todo el catálogo').waitFor();
  assert.equal(await clearButton(page).evaluate(element => element.disabled), false);
  await clearButton(page).click();
  assert.deepEqual(await stored(page), {});
  assert.equal(await clearButton(page).evaluate(element => element.disabled), true);
});

test('Si el almacenamiento rechaza el borrado, Limpiar no presenta el formulario como limpio', async t => {
  const { page } = await openProfile(t);
  await option(page, 'Pareja').click();
  await queryInput(page).fill('texto guardado');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new Error('Bloqueado'); };
  });
  await clearButton(page).click();
  await profile(page).getByRole('alert').filter({ hasText: 'No se pudieron borrar' }).waitFor();
  assert.equal(await statusOf(page, '¿Con quién vas?'), 'Pareja');
  assert.equal(await queryInput(page).inputValue(), 'texto guardado');
});

test('Descubrir mi plan guarda slugs y texto, y Editar los recupera', async t => {
  const { page, hybridRequests } = await openProfile(t);
  for (const name of ['Cafeterías', 'Comer y conversar', 'Amigos', 'Visitante', 'Hasta $500']) {
    await option(page, name).click();
  }
  await queryInput(page).fill('  desayuno   con vista  ');
  await page.getByText('5 filtros + texto elegidos').waitFor();
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/perfil-filtros.png' });

  await profile(page).locator('ion-button', { hasText: 'Descubrir mi plan' }).click();
  await page.waitForURL('**/plan');
  assert.deepEqual(await stored(page), {
    category: 'cafeterias',
    intention: 'comer-conversar',
    company: 'amigos',
    audience: 'turista',
    maxBudget: 500,
    query: 'desayuno con vista',
  });
  await page.getByText('No hay lugares para tu contexto todavía.', { exact: false }).waitFor();
  assert.equal(hybridRequests.at(-1).query, 'desayuno con vista');

  await page.locator('ion-router-outlet .ion-page:not(.ion-page-hidden) ion-button', { hasText: 'Editar' }).first().click();
  await page.waitForURL('**/profile');
  assert.equal(await option(page, 'Cafeterías').getAttribute('aria-pressed'), 'true');
  assert.equal(await option(page, 'Hasta $500').getAttribute('aria-pressed'), 'true');
  assert.equal(await queryInput(page).inputValue(), 'desayuno con vista');
});

test('Preferencias antiguas o inválidas no se aplican', async t => {
  const { page } = await openProfile(t, {
    storage: {
      [LEGACY_KEY]: JSON.stringify({ profile: 'Residente', companion: 'Pareja', intention: 'Relajarte', budget: '$400+' }),
      [PREFERENCES_KEY]: JSON.stringify({ company: 'xyz', maxBudget: 300, audience: 'residente', query: '  mar  ' }),
    },
  });
  assert.equal(await statusOf(page, '¿Con quién vas?'), 'Cualquiera');
  assert.equal(await statusOf(page, 'Presupuesto máximo por persona'), 'Cualquiera');
  assert.equal(await statusOf(page, 'Tu perfil'), 'Residente');
  assert.equal(await queryInput(page).inputValue(), 'mar');
});

test('Perfil en modo oscuro', async t => {
  const { page, errors } = await openProfile(t, { dark: true });
  await option(page, 'Naturaleza y aventura').click();
  await option(page, 'Relajarse').click();
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/perfil-filtros-oscuro.png' });
  assert.deepEqual(errors, []);
});
