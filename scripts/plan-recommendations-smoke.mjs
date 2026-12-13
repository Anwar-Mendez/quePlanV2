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
