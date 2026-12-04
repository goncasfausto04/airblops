/**
 * Vite build configuration.
 *
 *   npm run dev            dev server with hot reload (http://localhost:5173)
 *   npm run build          static site in dist/ (what Vercel serves)
 *   npm run build:single   everything inlined into dist-single/index.html — one
 *                          self-contained file for places that only accept a
 *                          single HTML file (e.g. an embed in a Google app)
 *
 * `@shared` points at ../shared (the protocol shared with the server).
 */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const shared = fileURLToPath(new URL('../shared', import.meta.url));

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    resolve: { alias: { '@shared': shared } },
    server: { fs: { allow: ['..'] } },
    plugins: single ? [viteSingleFile()] : [],
    build: {
      outDir: single ? 'dist-single' : 'dist',
      target: 'es2022',
      // three.js alone is ~600 kB; one chunk is fine for a game that needs all of it up front
      chunkSizeWarningLimit: 1500
    }
  };
});
