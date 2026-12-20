import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('Plan conserva la cancelación cuando AbortSignal no tiene throwIfAborted ni reason', async t => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { loadPlanRecommendations } = await vite.ssrLoadModule('/src/app/services/plan-recommendations.service.ts');
  const oldWebKitSignal = { aborted: true };

  await assert.rejects(
    loadPlanRecommendations({}, oldWebKitSignal),
    error => error instanceof DOMException && error.name === 'AbortError' &&
      error.message === 'Búsqueda cancelada.',
  );
});

const place = {
  id: '11111111-1111-4111-8111-111111111111',
  nombre: 'Café de prueba',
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
};

test('Plan usa el catálogo si la respuesta V2 llega completa tras el deadline compartido', async t => {
  process.env.VITE_SUPABASE_URL = 'https://catalog.example.invalid';
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'clave-de-prueba';
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('/functions/v1/buscar-lugares-hibrido')) {
      return new Response('no disponible', { status: 503 });
    }
    // El catálogo responde justo cuando expira el deadline de 10 s.
    await new Promise(resolve => setTimeout(resolve, 10_000));
    return Response.json([place]);
  };
  const { loadPlanRecommendations } = await vite.ssrLoadModule('/src/app/services/plan-recommendations.service.ts');
  const pending = loadPlanRecommendations({});
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(10_000);
  const result = await pending;
  assert.equal(result.recommendations.modo, 'catalogo');
  assert.equal(result.recommendations.resultados.length, 1);
  assert.equal(result.recommendations.resultados[0].nombre, 'Café de prueba');
});
