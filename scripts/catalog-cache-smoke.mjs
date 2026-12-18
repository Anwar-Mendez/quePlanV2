import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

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

test('La caché de catálogo tolera un AbortSignal sin throwIfAborted (WebKit antiguo)', async t => {
  process.env.VITE_SUPABASE_URL = 'https://catalog.example.invalid';
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'clave-de-prueba';
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => Response.json([place]);
  const { loadHomeCatalog } = await vite.ssrLoadModule('/src/app/services/catalog-cache.service.ts');

  const result = await loadHomeCatalog({}, { aborted: false });
  assert.equal(result.places.length, 1);
  assert.equal(result.places[0].nombre, 'Café de prueba');
  assert.equal(result.savedAt, null);
});
