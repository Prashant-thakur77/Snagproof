import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { mockApiPlugin } from './mock-server.ts';
import { readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** Writes dist/asset-manifest.json: every built chunk, so the service worker can cache the whole app for offline use. */
function assetManifestPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'snagproof-asset-manifest',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    closeBundle() {
      const dir = join(outDir, 'assets');
      if (!existsSync(dir)) return;
      const files = readdirSync(dir).filter((f) => /\.(js|css|woff2)$/.test(f)).map((f) => `/assets/${f}`);
      writeFileSync(join(outDir, 'asset-manifest.json'), JSON.stringify({ files }));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Live by default: `pnpm build` and `pnpm dev` talk to the API. Mocks are for tests
  // (vitest forces them) and screenshots (screenshots/run.ts sets VITE_DATA=mock); `VITE_DATA=mock pnpm dev`
  // works offline.
  const dataMode = process.env.VITEST ? 'mock' : (process.env.VITE_DATA ?? env.VITE_DATA ?? 'firebase');
  return {
    base: '/',
    plugins: [react(), tailwindcss(), mockApiPlugin(dataMode), assetManifestPlugin()],
    define: {
      'import.meta.env.VITE_DATA': JSON.stringify(dataMode),
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      assetsDir: 'assets',
    },
    server: {
      port: 5173,
    },
    preview: { port: 4173 },
    test: {
      environment: 'jsdom',
      globals: false,
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
    },
  };
});
