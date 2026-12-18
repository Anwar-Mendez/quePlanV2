import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const browser = await chromium.launch(executablePath ? { executablePath } : {});

/** El layout del WebView puede tardar un frame tras cambiar el viewport. */
async function assertNoHorizontalOverflow(page, locator) {
  let metrics;
  for (let attempt = 0; attempt < 20; attempt++) {
    metrics = await locator.evaluate(el => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      right: el.getBoundingClientRect().right,
      innerWidth: window.innerWidth,
    }));
    if (metrics.scrollWidth <= metrics.clientWidth + 1 && metrics.right <= metrics.innerWidth + 1) return;
    await page.waitForTimeout(50);
  }
  assert.fail(`Desbordamiento horizontal: ${JSON.stringify(metrics)}`);
}

try {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const catalogResponse = () => page.waitForResponse(
    response => new URL(response.url()).pathname.endsWith('/rpc/buscar_lugares_v2')
      && response.request().method() === 'POST',
    { timeout: 20000 },
  );
  const initialResponse = catalogResponse();
  await page.goto('http://127.0.0.1:4173/test', { waitUntil: 'networkidle' });
  const initial = await initialResponse;
  assert.equal(initial.ok(), true);
  const initialPlaces = await initial.json();
  const filterPanel = page.getByRole('region', { name: 'Filtros del catálogo' });
  const resident = filterPanel.getByRole('radio', { name: 'Residente', exact: true });
  await resident.focus();
  await resident.press('ArrowRight');
  assert.ok(await filterPanel.getByRole('radio', { name: 'Turista' }).isChecked());
  await filterPanel.getByRole('radio', { name: 'Turista' }).press('ArrowLeft');
  assert.ok(await resident.isChecked());
  await mkdir('artifacts', { recursive: true });
  const initialViewport = page.viewportSize();
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const target of await filterPanel.locator('label:has(input[type="radio"]), ion-input').all()) {
      const box = await target.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= width + 1,
        `El control debe caber y ser táctil a ${width}px`);
    }
    assert.equal(await resident.evaluate(input => getComputedStyle(input.closest('label')).outlineStyle), 'solid');
    await filterPanel.screenshot({ path: `artifacts/filtros-${width}.png` });
  }
  await page.setViewportSize(initialViewport);
  assert.ok(initialPlaces.length > 0);
  for (const place of initialPlaces) {
    assert.ok(Number.isInteger(place.precio_min_mxn));
    assert.ok(Number.isInteger(place.precio_max_mxn) && place.precio_max_mxn <= 400);
    assert.ok(Array.isArray(place.categorias_slugs));
    assert.ok(Array.isArray(place.etiquetas_slugs));
    assert.ok(place.etiquetas_slugs.includes('pareja'));
    assert.ok(place.etiquetas_slugs.includes('comer-conversar'));
    assert.ok(Array.isArray(place.imagenes_rutas));
    assert.ok(place.latitud === null || Number.isFinite(place.latitud));
    assert.ok(place.longitud === null || Number.isFinite(place.longitud));
    if (place.portada_ruta !== null) assert.ok(place.imagenes_rutas.includes(place.portada_ruta));
  }
  const sugart = initialPlaces.find(place => place.nombre === 'Cafetería 2D Sugart Av. la Luna');
  assert.ok(sugart && sugart.portada_ruta && Number.isFinite(sugart.latitud) && Number.isFinite(sugart.longitud));
  await page.getByText('Cafetería 2D Sugart Av. la Luna', { exact: true }).waitFor({ timeout: 20000 });
  await page.getByText('Nyam Nyam Korean BBQ', { exact: true }).waitFor({ timeout: 20000 });
  // La tarjeta compartida debe renderizar la portada real y conservar el enlace por ID.
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: sugart.nombre, exact: true }) });
  const cover = card.locator('img');
  await cover.scrollIntoViewIfNeeded();
  await card.locator('img[data-ready="true"]').waitFor({ timeout: 20000 });
  assert.ok(await cover.evaluate(img => img.naturalWidth > 0));
  assert.ok(decodeURIComponent(await cover.getAttribute('src')).endsWith(sugart.portada_ruta));
  assert.equal(await card.getByRole('link', { name: `Ver ficha de ${sugart.nombre}` }).getAttribute('href'), `/places/${sugart.id}`);
  assert.ok(await card.getByText('MXN por persona (estimado)', { exact: false }).count());
  const fallbackPage = await browser.newPage({ viewport: { width: 360, height: 800 } });
  try {
    await fallbackPage.route('**/storage/v1/object/public/imagenes-lugares/**', route => route.abort());
    await fallbackPage.goto('http://127.0.0.1:4173/test');
    const fallbackCard = fallbackPage.getByRole('article').filter({ has: fallbackPage.getByRole('heading', { name: sugart.nombre, exact: true }) });
    await fallbackCard.scrollIntoViewIfNeeded({ timeout: 20000 });
    await fallbackCard.getByText('Fotografía no disponible', { exact: true }).waitFor({ timeout: 20000 });
    assert.equal(await fallbackCard.locator('img').count(), 0);
    assert.ok(await fallbackCard.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  } finally {
    await fallbackPage.close();
  }
  assert.equal(await page.getByText('Café Brisa (DEMO)', { exact: true }).count(), 0);
  assert.equal(await page.getByText('Mesa Coral (DEMO)', { exact: true }).count(), 0);
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/catalogo-andy-movil.png', fullPage: true });
  const originalViewport = page.viewportSize();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await card.scrollIntoViewIfNeeded();
    assert.ok(await card.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return bounds.width > 0 && bounds.left >= 0 && bounds.right <= window.innerWidth + 1
        && element.scrollWidth <= element.clientWidth + 1;
    }), `La tarjeta debe caber a ${width}px`);
    await card.screenshot({ path: `artifacts/tarjeta-catalogo-${width}.png` });
  }
  await page.setViewportSize(originalViewport);
  // Un rango que se superpone no basta: el máximo estimado debe caber en el presupuesto.
  await page.locator('ion-input').nth(1).locator('input').fill('200');
  const strictResponse = catalogResponse();
  await page.getByRole('button', { name: 'Buscar lugares' }).click();
  const strict = await strictResponse;
  assert.equal(strict.ok(), true);
  const strictPlaces = await strict.json();
  assert.ok(strictPlaces.length > 0);
  assert.ok(strictPlaces.every(place => Number.isInteger(place.precio_max_mxn) && place.precio_max_mxn <= 200));
  await page.getByText('Macchinetta Art & Coffee', { exact: true }).waitFor({ timeout: 20000 });
  await page.getByText('Cafetería 2D Sugart Av. la Luna', { exact: true }).waitFor({ state: 'hidden', timeout: 20000 });
  console.log('Éxito: contrato V2, coordenadas, imágenes y presupuesto máximo estricto.');

  await page.locator('ion-input').nth(0).locator('input').fill('0');
  await page.locator('ion-input').nth(1).locator('input').fill('50');
  await page.getByRole('button', { name: 'Buscar lugares' }).click();
  await page.getByText('No encontramos lugares para estos filtros.').waitFor({ timeout: 20000 });
  const resetResponse = catalogResponse();
  await page.getByRole('button', { name: 'Restablecer filtros' }).click();
  const reset = await resetResponse;
  assert.ok(reset.ok());
  const allPlaces = await reset.json();
  const expectedCovers = {
  "40a613b1-bc21-4f17-a711-68b965e69a01": "playa-delfines.jpg",
  "40a613b1-bc21-4f17-a711-68b965e69a02": "playa-langosta.webp",
  "40a613b1-bc21-4f17-a711-68b965e69a03": "parque-kabah.jpg",
  "40a613b1-bc21-4f17-a711-68b965e69a04": "palapas.jpg",
  "40a613b1-bc21-4f17-a711-68b965e69a05": "museo-maya.jpg",
  "40a613b1-bc21-4f17-a711-68b965e69a06": "zona-elrey.jpg",
  "40a613b2-bc21-4f17-a711-68b965e69a01": "bromelia-cancun.jpg",
  "40a613b2-bc21-4f17-a711-68b965e69a02": "18ceroseis.jpeg",
  "40a613b2-bc21-4f17-a711-68b965e69a03": "alynea.jpg",
  "40a613b2-bc21-4f17-a711-68b965e69a04": "mixao-banderillas.jpg",
  "40a613b2-bc21-4f17-a711-68b965e69a05": "rai-udon.jpg",
  "40a613b2-bc21-4f17-a711-68b965e69a06": "parque-cancun.png",
  "40a613b3-bc21-4f17-a711-68b965e69a01": "battlekart-cancun.jpg",
  "40a613b3-bc21-4f17-a711-68b965e69a02": "acuario-interactivo.webp",
  "40a613b3-bc21-4f17-a711-68b965e69a03": "teatro-8-de-octubre.jpg",
  "40a613b3-bc21-4f17-a711-68b965e69a04": "parque-de-la-equidad.jpg",
  "40a613b3-bc21-4f17-a711-68b965e69a05": "playa-del-nino.jpg",
  "40a613b3-bc21-4f17-a711-68b965e69a06": "playa-marlin.jpg",
  "40a613b4-bc21-4f17-a711-68b965e69a01": "mayan-bowl.webp",
  "40a613b4-bc21-4f17-a711-68b965e69a02": "casa-de-la-cultura.jpg",
  "40a613b4-bc21-4f17-a711-68b965e69a03": "malecon-tajamar.webp",
  "40a613b4-bc21-4f17-a711-68b965e69a04": "jardin-del-arte.jpg",
  "40a613b4-bc21-4f17-a711-68b965e69a05": "coapenitos-nader.jpg",
  "40a613b4-bc21-4f17-a711-68b965e69a06": "el-pocito-centro.jpg"
};
  assert.ok(allPlaces.length >= 30);
  assert.equal(new Set(allPlaces.map(place => place.id)).size, allPlaces.length);
  for (const [id, cover] of Object.entries(expectedCovers)) {
    const place = allPlaces.find(item => item.id === id);
    assert.ok(place, 'Falta lugar de lotes 1–4: ' + id);
    assert.equal(place.portada_ruta, cover);
    assert.ok(place.imagenes_rutas.includes(cover));
    assert.ok(Number.isFinite(place.latitud) && Number.isFinite(place.longitud));
    assert.ok(place.categorias_slugs.length && place.etiquetas_slugs.length);
    const photo = await page.request.get(new URL('/storage/v1/object/public/imagenes-lugares/' + encodeURIComponent(cover), reset.url()).href);
    assert.ok(photo.ok());
    assert.match(photo.headers()['content-type'] ?? '', /^image\//);
  }
  assert.equal(allPlaces.find(p=>p.id==='40a613b3-bc21-4f17-a711-68b965e69a01').precio_min_mxn,400);
  assert.equal(allPlaces.find(p=>p.id==='40a613b3-bc21-4f17-a711-68b965e69a01').precio_max_mxn,null);
  assert.equal(allPlaces.find(p=>p.id==='40a613b3-bc21-4f17-a711-68b965e69a03').precio_max_mxn,null);
  assert.ok(!allPlaces.some(p=>p.id==='40a613b4-bc21-4f17-a711-68b965e69a07'));
  assert.equal(allPlaces.find(p=>p.id==='40a613b4-bc21-4f17-a711-68b965e69a02').precio_max_mxn,null);
  assert.equal(allPlaces.find(p=>p.id==='40a613b4-bc21-4f17-a711-68b965e69a01').precio_min_mxn,230);
  await page.getByText('Divino Pinto - Art & Wine Experiences', { exact: true }).waitFor({ timeout: 20000 });
  assert.deepEqual(errors, []);
  console.log('Éxito: catálogo, presupuesto, estado vacío y restablecimiento.');

  // UI de recomendaciones: usar respuestas controladas, sin llamadas adicionales al motor.
  const recommendationPage = await browser.newPage({ viewport: { width: 360, height: 800 } });
  const recommendationErrors = [];
  recommendationPage.on('pageerror', error => recommendationErrors.push(error.message));
  try {
    const ranked = allPlaces.slice(0, 4).map((place, index) => ({
      ...place,
      similitud: 0.8 - index * 0.1,
      score: 0.9 - index * 0.1,
      razones: index === 1 ? [] : ['Intención registrada en el lugar.', 'Intención registrada en el lugar.', '  '],
    }));
    let payload = { version_ranking: 2, modo: 'hibrido', motivo_fallback: null, resultados: ranked.slice(0, 3) };
    await recommendationPage.route('**/rest/v1/rpc/buscar_lugares_v2', route => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify(initialPlaces),
    }));
    await recommendationPage.route('**/functions/v1/buscar-lugares-hibrido', route => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify(payload),
    }));
    await recommendationPage.goto('http://127.0.0.1:4173/test');
    const run = recommendationPage.getByRole('button', { name: 'Probar búsqueda híbrida' });
    const results = recommendationPage.getByRole('region', { name: 'Resultados de recomendaciones' });
    await run.click();
    await results.getByText('3 recomendación(es) según tu contexto', { exact: true }).waitFor();
    const cards = results.getByRole('article');
    assert.equal(await cards.count(), 3);
    assert.deepEqual(await cards.locator('h3').allTextContents(), ranked.slice(0, 3).map(place => place.nombre));
    assert.equal(await cards.first().getByText('Intención registrada en el lugar.', { exact: true }).count(), 1);
    await cards.nth(1).getByText('No hay una explicación disponible para este lugar.', { exact: true }).waitFor();
    assert.equal(await cards.first().getByRole('link').getAttribute('href'), `/places/${ranked[0].id}`);
    assert.ok(await cards.evaluateAll(elements => elements.every(el => el.scrollWidth <= el.clientWidth + 1)));
    await results.screenshot({ path: 'artifacts/recomendaciones-tovar-movil.png' });
    await recommendationPage.setViewportSize({ width: 1280, height: 900 });
    await results.screenshot({ path: 'artifacts/recomendaciones-tovar-escritorio.png' });

    payload = { version_ranking: 2, modo: 'catalogo', motivo_fallback: 'sin_vector_consulta', resultados: ranked.slice(0, 3).map(place => ({ ...place, similitud: null, score: null })) };
    await run.click();
    await results.getByText('3 opción(es) del catálogo, sin similitud vectorial', { exact: true }).waitFor();
    assert.equal(await results.getByRole('article').count(), 3);
    assert.equal(await results.getByText('Por qué coincide', { exact: true }).count(), 0);
    await results.getByText('Motivos del filtro', { exact: true }).first().waitFor();

    payload = { version_ranking: 2, modo: 'vacio', motivo_fallback: null, resultados: [] };
    await run.click();
    await results.getByText('No encontramos lugares para este contexto.', { exact: true }).waitFor();
    assert.equal(await results.getByRole('article').count(), 0);
    // Rechazar respuestas que incumplan el contrato, sin mostrar tarjetas.
    payload = { version_ranking: 2, modo: 'hibrido', motivo_fallback: null, resultados: [ranked[0], ranked[0]] };
    await run.click();
    await recommendationPage.getByRole('alert').filter({ hasText: 'Respuesta inesperada del recomendador.' }).waitFor();
    assert.equal(await results.count(), 0);

    payload = { version_ranking: 2, modo: 'hibrido', motivo_fallback: null, resultados: ranked };
    await run.click();
    await recommendationPage.getByRole('alert').filter({ hasText: 'Respuesta inesperada del recomendador.' }).waitFor();
    assert.equal(await results.count(), 0);

    // Una nueva petición válida debe recuperarse del error.
    payload = { version_ranking: 2, modo: 'hibrido', motivo_fallback: null, resultados: ranked.slice(0, 3) };
    await run.click();
    await results.getByText('3 recomendación(es) según tu contexto', { exact: true }).waitFor();
    assert.equal(await results.getByRole('article').count(), 3);
    assert.deepEqual(recommendationErrors, []);
    console.log('Éxito: tarjetas, orden, límite, motivos, fallback, vacío, rechazo de respuestas inválidas y recuperación.');
  } finally {
    await recommendationPage.close();
  }

  // Validación real de la relación de imágenes en la ficha (sin interceptar Supabase).
  const realDetail = await browser.newPage({ viewport: { width: 393, height: 852 } });
  try {
    for (const place of allPlaces) {
      await realDetail.goto(`http://127.0.0.1:4173/places/${place.id}`);
      const gallery = realDetail.getByRole('region', { name: `Galería de ${place.nombre}`, exact: true });
      const firstPath = place.portada_ruta ?? place.imagenes_rutas[0];
      if (!firstPath) {
        await gallery.getByText('Fotografía no disponible', { exact: true }).waitFor();
        continue;
      }
      const photo = gallery.locator('[aria-hidden="false"] img[data-ready="true"]');
      await photo.waitFor({ timeout: 20000 });
      const url = new URL(await photo.getAttribute('src'));
      assert.equal(decodeURIComponent(url.pathname), '/storage/v1/object/public/imagenes-lugares/' + firstPath, place.nombre);
      assert.ok(await photo.evaluate(img => img.naturalWidth > 0), place.nombre);
      if (place.nombre === 'Casa de la Cultura de Cancún') {
        const thumbs = gallery.getByRole('button', { name: /^Ampliar fotografía/ });
        assert.equal(await thumbs.count(), 2);
        for (const width of [360, 1024]) {
          await realDetail.setViewportSize({ width, height: 850 });
          for (const thumb of await thumbs.all()) await thumb.locator('img[data-ready="true"]').waitFor();
          const main = await photo.boundingBox();
          const top = await thumbs.first().boundingBox();
          const bottom = await thumbs.last().boundingBox();
          assert.ok(main.width > top.width && top.x >= main.x + main.width - 1);
          assert.ok(bottom.y >= top.y + top.height - 1);
          await gallery.screenshot({ path: `artifacts/galeria-casa-cultura-${width}.png` });
        }
        const sources = await thumbs.locator('img').evaluateAll(images => images.map(img => img.src));
        assert.equal(new Set([url.href, ...sources]).size, 3);
        await thumbs.last().click();
        await gallery.getByText('3 de 3', { exact: true }).waitFor();
        assert.equal(await photo.getAttribute('src'), sources[1]);
      }
      if (place.id === sugart.id) {
        await gallery.screenshot({ path: 'artifacts/carrusel-foto-real.png' });
        const detail = realDetail.getByRole('article', { name: place.nombre, exact: true });
        for (const width of [320, 360, 390, 430, 768, 1024]) {
          await realDetail.setViewportSize({ width, height: 900 });
          await assertNoHorizontalOverflow(realDetail, detail);
          await detail.screenshot({ path: `artifacts/ficha-real-${width}.png` });
        }
      }
    }
  } finally {
    await realDetail.close();
  }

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
      id: selectedId,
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
  await page.route('**/rest/v1/lugares?**', async (route) => {
    const idFilter = new URL(route.request().url()).searchParams.get('id');
    const matching = idFilter?.startsWith('eq.')
      ? places.filter((place) => place.id === decodeURIComponent(idFilter.slice(3)))
      : places;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(matching),
    });
  });
  await page.goto('http://127.0.0.1:4173/map', { waitUntil: 'domcontentloaded' });
  await page.locator('.leaflet-marker-icon[title="Lugar Beta"]').click({ timeout: 20000 });
  await page.getByRole('heading', { name: 'Lugar Beta' }).waitFor();
  await page.getByRole('button', { name: 'Ver ficha del comercio' }).click();
  await page.waitForURL(`**/places/${selectedId}`);
  assert.equal(new URL(page.url()).pathname, `/places/${selectedId}`);
  await page.getByRole('heading', { name: 'Lugar Beta', level: 1 }).waitFor();
  await page.getByText('Un lugar beta de prueba.', { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log('Éxito: el pin seleccionado navega y abre su ficha remota.');

} finally {
  await browser.close();
}
