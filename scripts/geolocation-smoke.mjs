import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseUrl = 'http://127.0.0.1:4173';
const place = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Cafetería de prueba',
  descripcion: 'Un lugar del catálogo',
  direccion: 'Cancún',
  categorias: ['Cafetería'],
  etiquetas: [],
  categorias_slugs: ['cafeterias'],
  etiquetas_slugs: [],
  imagenes_rutas: [],
  portada_ruta: null,
  precio_min_mxn: 150,
  precio_max_mxn: 200,
  duracion_minutos: 60,
  horarios_texto: null,
  publico_objetivo: 'ambos',
  latitud: 21.1338,
  longitud: -86.8513,
};
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const browser = await chromium.launch(executablePath ? { executablePath } : {});

async function simulateLocation(page, scenario, accuracy = 120) {
  await page.addInitScript(({ scenario, accuracy }) => {
    const position = {
      coords: { latitude: scenario === 'android-invalid' ? 91 : 21.1338, longitude: -86.8513, accuracy },
      timestamp: Date.now(),
    };
    window.locationCalls = [];
    if (scenario === 'web') {
      navigator.permissions.query = async () => ({ state: 'prompt' });
      navigator.geolocation.getCurrentPosition = (success, _error, options) => {
        window.locationCalls.push(['getCurrentPosition', options]);
        window.finishLocation = () => success(position);
      };
      return;
    }

    // Simula las respuestas del puente Capacitor, sin depender del GPS del runner.
    window.androidBridge = {};
    window.Capacitor = {
      PluginHeaders: [{
        name: 'Geolocation',
        methods: ['checkPermissions', 'requestPermissions', 'getCurrentPosition']
          .map(name => ({ name, rtype: 'promise' })),
      }],
      nativePromise: async (plugin, method, options) => {
        window.locationCalls.push([method, options]);
        if (method === 'checkPermissions') {
          if (scenario === 'android-disabled' && !window.gpsEnabled) throw { code: 'OS-PLUG-GLOC-0007' };
          if (scenario === 'android-already-approximate') return { coarseLocation: 'granted', location: 'denied' };
          return { coarseLocation: 'prompt', location: 'prompt' };
        }
        if (method === 'requestPermissions') {
          return {
            coarseLocation: scenario === 'android-denied' ? 'denied' : 'granted',
            location: scenario === 'android-precise' ? 'granted' : 'denied',
          };
        }
        if (method === 'getCurrentPosition') {
          return new Promise((resolve, reject) => {
            window.finishLocation = () => scenario === 'android-timeout'
              ? reject({ code: 'OS-PLUG-GLOC-0010' })
              : resolve(position);
          });
        }
        throw new Error(`Método inesperado: ${plugin}.${method}`);
      },
    };
  }, { scenario, accuracy });
}

async function mockCatalog(page) {
  await page.route('**/rest/v1/rpc/buscar_lugares_v2', route => route.fulfill({ json: [place] }));
  await page.route('**/rest/v1/lugares?**', route => route.fulfill({ json: [] }));
  await page.route('https://tile.openstreetmap.org/**', route => route.abort());
}

try {
  await mkdir('artifacts', { recursive: true });
  for (const scenario of ['web', 'android-granted', 'android-denied', 'android-timeout', 'android-disabled']) {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await mockCatalog(page);
    await simulateLocation(page, scenario);

    try {
      await page.goto(baseUrl + '/map');
      await page.getByText('Catálogo y ubicación', { exact: true }).click();
      await page.waitForURL(baseUrl + '/test');
      const card = page.getByRole('heading', { name: place.nombre });
      await card.waitFor();
      assert.deepEqual(await page.evaluate(() => window.locationCalls), []);
      await page.getByRole('button', { name: 'Usar mi ubicación (GPS)' }).click();

      if (scenario === 'android-disabled') {
        await page.getByRole('alert').filter({ hasText: /activa la ubicación del dispositivo/i }).waitFor();
      } else if (scenario === 'android-denied') {
        await page.getByRole('alert').filter({ hasText: /permiso de ubicación denegado/i }).waitFor();
      } else {
        await page.locator('ion-button', { hasText: 'Obteniendo ubicación…' })
          .locator('button:disabled').waitFor();
        assert.equal(await page.getByRole('button', { name: 'Activar ubicación' }).isDisabled(), true);
        await page.waitForFunction(() => typeof window.finishLocation === 'function');
        await page.evaluate(() => window.finishLocation());
        if (scenario === 'android-timeout') {
          await page.getByRole('alert').filter({ hasText: /no se obtuvo la ubicación a tiempo/i }).waitFor();
        } else {
          await page.getByRole('status').filter({ hasText: /21\.1338, -86\.8513.*120 m/ }).waitFor();
        }
      }

      const requestedPermission = scenario !== 'web' && scenario !== 'android-disabled';
      const requestedPosition = scenario !== 'android-denied' && scenario !== 'android-disabled';
      const methods = scenario === 'web' ? [] : ['checkPermissions'];
      if (requestedPermission) methods.push('requestPermissions');
      if (requestedPosition) methods.push('getCurrentPosition');
      const calls = await page.evaluate(() => window.locationCalls);
      assert.deepEqual(calls.map(([method]) => method), methods);
      if (requestedPermission) assert.deepEqual(calls[1][1].permissions, ['coarseLocation']);
      if (requestedPosition) {
        const options = calls.at(-1)[1];
        assert.equal(options.enableHighAccuracy, false);
        assert.equal(options.timeout, 15000);
      }

      const catalogRequest = page.waitForResponse(response => response.url().endsWith('/buscar_lugares_v2'));
      await page.getByRole('button', { name: 'Buscar lugares' }).click();
      assert.equal((await catalogRequest).status(), 200);
      await card.waitFor();
      await page.getByRole('region', { name: 'Ubicación opcional' })
        .screenshot({ path: `artifacts/gps-${scenario}.png` });

      if (scenario === 'android-disabled') {
        await page.evaluate(() => { window.gpsEnabled = true; });
        await page.getByRole('button', { name: 'Reintentar ubicación' }).click();
        await page.waitForFunction(() => typeof window.finishLocation === 'function');
        await page.evaluate(() => window.finishLocation());
        await page.getByRole('status').filter({ hasText: /GPS obtenido/ }).waitFor();
        assert.deepEqual(await page.evaluate(() => window.locationCalls.slice(1).map(([method]) => method)),
          ['checkPermissions', 'requestPermissions', 'getCurrentPosition']);
      }
      const callsBeforeMap = await page.evaluate(() => window.locationCalls);
      await page.getByText('Elegir zona en el mapa', { exact: true }).click();
      await page.waitForURL(baseUrl + '/map');
      const zone = page.getByRole('button', { name: 'Playa del Carmen', exact: true })
        .and(page.locator('button[aria-pressed]'));
      await zone.click();
      assert.equal(await zone.getAttribute('aria-pressed'), 'true');
      assert.deepEqual(await page.evaluate(() => window.locationCalls), callsBeforeMap);
      if (scenario === 'web') {
        await page.evaluate(() => { window.finishLocation = undefined; });
        await page.getByRole('button', { name: 'Ver mi ubicación' }).click();
        await page.waitForFunction(() => typeof window.finishLocation === 'function');
        await page.evaluate(() => window.finishLocation());
        await page.getByRole('status').filter({ hasText: /21\.13380, -86\.85130/ }).waitFor();
        await page.locator('.leaflet-tooltip', { hasText: 'Tu ubicación' }).waitFor();
        const options = await page.evaluate(() => window.locationCalls.at(-1)[1]);
        assert.equal(options.enableHighAccuracy, true);
        assert.equal(options.maximumAge, 0);
        await page.screenshot({ path: 'artifacts/gps-mapa-posicion.png' });
        await zone.click();
        await page.locator('.leaflet-tooltip', { hasText: 'Tu ubicación' }).waitFor({ state: 'detached' });
      }
      assert.deepEqual(errors, []);
      console.log(`GPS opcional: ${scenario} correcto, catálogo disponible y selección manual de zona.`);
    } finally {
      await page.close();
    }
  }

  for (const [scenario, accuracy, error] of [
    ['android-precise', 12],
    ['android-granted', 3200],
    ['android-already-approximate', 3200],
    ['android-denied', 120, /permiso de ubicación denegado/i],
    ['android-disabled', 120, /activa la ubicación del dispositivo/i],
    ['android-timeout', 120, /no se obtuvo la ubicación a tiempo/i],
    ['android-invalid', 120, /no pudimos obtener tu ubicación/i],
  ]) {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await mockCatalog(page);
    await simulateLocation(page, scenario, accuracy);

    try {
      await page.goto(baseUrl + '/map');
      assert.deepEqual(await page.evaluate(() => window.locationCalls), []);
      await page.getByRole('button', { name: 'Ver mi ubicación' }).tap();
      const requestsPosition = !['android-denied', 'android-disabled'].includes(scenario);
      const zone = page.getByRole('button', { name: 'Playa del Carmen', exact: true })
        .and(page.locator('button[aria-pressed]'));
      const locationPin = page.locator('.leaflet-tooltip', { hasText: 'Tu ubicación' });

      if (requestsPosition) {
        await page.waitForFunction(() => typeof window.finishLocation === 'function');
        await page.evaluate(() => window.finishLocation());
      }

      const calls = await page.evaluate(() => window.locationCalls);
      const expectedMethods = ['checkPermissions'];
      if (!['android-disabled', 'android-already-approximate'].includes(scenario)) {
        expectedMethods.push('requestPermissions');
      }
      if (requestsPosition) expectedMethods.push('getCurrentPosition');
      assert.deepEqual(calls.map(([method]) => method), expectedMethods);
      if (expectedMethods.includes('requestPermissions')) {
        assert.deepEqual(calls[1][1].permissions, ['location']);
      }
      if (requestsPosition) {
        const options = calls.at(-1)[1];
        assert.equal(options.enableHighAccuracy, scenario === 'android-precise');
        assert.equal(options.maximumAge, 0);
        assert.equal(options.timeout, 15000);
      }

      if (error) {
        await page.getByRole('alert').filter({ hasText: error }).waitFor();
        await page.locator('ion-button', { hasText: 'Reintentar ubicación' }).locator('button:enabled').waitFor();
        assert.equal(await locationPin.count(), 0);
      } else {
        await page.getByRole('status').filter({ hasText: /21\.13380, -86\.85130/ })
          .filter({ hasText: `${accuracy} m` }).waitFor();
        await locationPin.waitFor();
        if (accuracy === 3200) {
          const fits = await page.locator('.leaflet-overlay-pane path').first().evaluate(circle => {
            const radius = circle.getBoundingClientRect();
            const map = circle.closest('.leaflet-container').getBoundingClientRect();
            return radius.width > 16 && radius.width <= map.width && radius.height <= map.height;
          });
          assert.ok(fits, 'El círculo de precisión aproximada debe caber dentro del mapa');
        }
      }

      await page.screenshot({ path: `artifacts/gps-mapa-${scenario}.png` });
      await zone.tap();
      assert.equal(await zone.getAttribute('aria-pressed'), 'true');
      await locationPin.waitFor({ state: 'detached' });
      assert.deepEqual(await page.evaluate(() => window.locationCalls), calls);

      if (scenario === 'android-precise') {
        await page.evaluate(() => { window.finishLocation = undefined; });
        await page.getByRole('button', { name: 'Ver mi ubicación' }).tap();
        await page.waitForFunction(() => typeof window.finishLocation === 'function');
        await zone.tap();
        assert.equal(await page.getByRole('button', { name: 'Buscando tu ubicación…' }).isDisabled(), true);
        await page.evaluate(() => window.finishLocation());
        await page.getByRole('button', { name: 'Ver mi ubicación' }).waitFor();
        assert.equal(await locationPin.count(), 0);
        assert.equal(await zone.getAttribute('aria-pressed'), 'true');
      }

      await page.getByText('Catálogo y ubicación', { exact: true }).tap();
      await page.waitForURL(baseUrl + '/test');
      await page.getByRole('heading', { name: place.nombre }).waitFor();
      assert.deepEqual(errors, []);
      console.log(`GPS en Mapa: ${scenario} correcto, catálogo y zonas disponibles.`);
    } finally {
      await page.close();
    }
  }

  // Comprueba en el build web la selección de la variante específica del WebView iOS.
  const iosPage = await browser.newPage();
  try {
    await iosPage.addInitScript(() => { window.CapacitorCustomPlatform = { name: 'ios' }; });
    await iosPage.route('**/rest/v1/rpc/buscar_lugares_v2', route => route.fulfill({
      json: [{ ...place, portada_ruta: 'sugart.webp', imagenes_rutas: ['sugart.webp'] }],
    }));
    await iosPage.goto(baseUrl + '/test');
    // La foto está debajo de los filtros y usa loading="lazy": en CI no se
    // descarga hasta que se desplaza al área visible de la página.
    const card = iosPage.getByRole('article').filter({
      has: iosPage.getByRole('heading', { name: place.nombre, exact: true }),
    });
    const cover = card.locator('img');
    await cover.scrollIntoViewIfNeeded();
    await card.locator('img[data-ready="true"]').waitFor();
    const src = await cover.getAttribute('src');
    assert.ok(src, 'La portada debe tener una ruta de imagen');
    assert.match(src, /\.jpg$/);
    const response = await iosPage.request.get(new URL(src, baseUrl).href);
    assert.ok(response.ok());
    assert.deepEqual([...(await response.body()).subarray(0, 3)], [255, 216, 255]);
  } finally {
    await iosPage.close();
  }
} finally {
  await browser.close();
}
