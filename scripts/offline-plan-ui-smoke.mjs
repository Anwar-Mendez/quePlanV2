import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Simula conectividad y respuestas en el navegador. La prueba no consume cuota.
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const PREFERENCES_KEY = 'queplan-plan-preferences-v2';
const DEFAULT_PREFERENCES = {
  audience: 'turista',
  company: 'pareja',
  intention: 'comer-conversar',
  maxBudget: 500,
};
const SOLO_PREFERENCES = {
  audience: 'turista',
  company: 'solo',
  intention: 'comer-conversar',
  maxBudget: 500,
};
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const browser = await chromium.launch(executablePath ? { executablePath } : {});

try {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  const requests = [];
  let failNext = false;
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(([key, preferences]) => {
    if (sessionStorage.getItem('offline-seeded')) return;
    sessionStorage.setItem('offline-seeded', '1');
    localStorage.setItem(key, JSON.stringify(preferences));
  }, [PREFERENCES_KEY, DEFAULT_PREFERENCES]);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'onLine', {
      get: () => sessionStorage.getItem('test-connected') === 'yes',
    });
  });
  await page.route('**/rest/v1/**', route => route.fulfill({ json: [] }));
  await page.route('**/functions/v1/buscar-lugares-hibrido', route => {
    const body = route.request().postDataJSON();
    requests.push(body);
    if (failNext) {
      failNext = false;
      return route.fulfill({ status: 400, json: { error: 'Solicitud inválida' } });
    }
    if (body.company === 'solo') {
      return route.fulfill({ json: {
        version_ranking: 2, modo: 'vacio', motivo_fallback: 'sin_candidatos', resultados: [],
      } });
    }
    return route.fulfill({ json: {
      version_ranking: 2,
      modo: 'catalogo',
      motivo_fallback: 'sin_vector',
      resultados: [{
        id: '11111111-1111-4111-8111-111111111111', nombre: 'Café del catálogo',
        descripcion: 'Café de prueba', direccion: 'Cancún', categorias: ['Cafeterías'],
        categorias_slugs: ['cafeterias'], etiquetas: [], etiquetas_slugs: [], publico_objetivo: 'ambos',
        precio_min_mxn: 150, precio_max_mxn: 400, duracion_minutos: 60, horarios_texto: null,
        latitud: null, longitud: null, portada_ruta: null, imagenes_rutas: [],
        razones: ['Dentro de tu presupuesto'], score: null, similitud: null,
      }],
    } });
  });

  await page.goto(baseUrl + '/plan', { waitUntil: 'domcontentloaded' });
  const plan = page.getByRole('region', { name: 'Solicitud al catálogo' });
  const submit = plan.getByRole('button', { name: 'Solicitar plan' });
  const waitButtonState = disabled => page.waitForFunction((expected) => {
    const host = document.querySelector('section[aria-label="Solicitud al catálogo"] ion-button');
    const button = host?.shadowRoot?.querySelector('button');
    return button instanceof HTMLButtonElement && button.disabled === expected;
  }, disabled);
  const setConnectivity = connected => page.evaluate((value) => {
    sessionStorage.setItem('test-connected', value ? 'yes' : 'no');
    window.dispatchEvent(new Event(value ? 'online' : 'offline'));
  }, connected);
  const setPreferences = preferences => page.evaluate(([key, value]) => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [PREFERENCES_KEY, preferences]);

  await plan.getByText(/sin conexión/i).waitFor();
  await submit.click();
  const pending = plan.getByText('Solicitud guardada. Se enviará cuando vuelva la conexión.');
  await pending.waitFor();
  await plan.screenshot({ path: 'artifacts/manual-offline.png' });
  await waitButtonState(true);
  assert.equal(await submit.isDisabled(), true);
  assert.equal(requests.length, 0);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await pending.waitFor();
  assert.equal(requests.length, 0);
  await setConnectivity(true);
  const place = plan.getByRole('heading', { name: 'Café del catálogo' });
  await place.waitFor();
  await plan.getByText('Dentro de tu presupuesto', { exact: true }).waitFor();
  assert.deepEqual(requests, [{
    audience: 'turista', company: 'pareja', intention: 'comer-conversar',
    maxBudget: 500, limit: 3, rankingVersion: 2,
  }]);

  await setConnectivity(false);
  await setPreferences(SOLO_PREFERENCES);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await submit.waitFor();
  assert.equal(await place.isVisible(), false);
  await setConnectivity(true);
  failNext = true;
  await submit.click();
  const dismiss = plan.getByRole('button', { name: 'Descartar solicitud' });
  await dismiss.waitFor();
  assert.deepEqual(requests[1], {
    audience: 'turista', company: 'solo', intention: 'comer-conversar',
    maxBudget: 500, limit: 3, rankingVersion: 2,
  });
  await dismiss.click();
  await plan.getByText('Consulta hasta tres lugares del catálogo para este plan.').waitFor();
  await waitButtonState(false);
  assert.equal(await submit.isEnabled(), true);
  assert.equal(requests.length, 2);
  await submit.click();
  await plan.getByText('No encontramos lugares para este contexto.').waitFor();
  assert.equal(requests.length, 3);

  await setConnectivity(false);
  await setPreferences(DEFAULT_PREFERENCES);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await place.waitFor();
  assert.equal(requests.length, 3);

  // Descartar un reintento fallido no debe ocultar el resultado válido anterior del mismo contexto.
  await setConnectivity(true);
  failNext = true;
  await submit.click();
  await dismiss.waitFor();
  await dismiss.click();
  await place.waitFor();
  await plan.getByText('Dentro de tu presupuesto', { exact: true }).waitFor();
  assert.equal(requests.length, 4);
  assert.deepEqual(errors, []);
  console.log('Plan offline: persistencia, reconexión, respuesta del catálogo y descarte verificados.');
} finally {
  await browser.close();
}
