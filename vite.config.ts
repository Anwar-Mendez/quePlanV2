import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.');
  const buildEnv = JSON.stringify({
    VITE_SUPABASE_URL: env.VITE_SUPABASE_URL ?? null,
    VITE_SUPABASE_PUBLISHABLE_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY ?? null,
  });
  return {
    plugins: [react(), {
      name: 'queplan-build-env',
      generateBundle() {
        // Capacitor copia esta huella con el bundle; la preparación del release la
        // compara con el entorno actual antes de aprobar los assets empaquetados.
        this.emitFile({ type: 'asset', fileName: 'queplan-build-env.json', source: buildEnv });
      },
    }],
  };
});
