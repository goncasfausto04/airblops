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
 *
 * Builds need VITE_SERVER_URL (the Render server): without it the game cannot
 * check the password, so its password screen stays locked. On Vercel a missing
 * or malformed value fails the build with instructions, so a broken deployment
 * never goes live; local builds only warn.
 */
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const shared = fileURLToPath(new URL('../shared', import.meta.url));

/** Problem with the configured server URL, or null if it looks usable. */
function serverUrlProblem(value) {
  const raw = (value ?? '').trim();
  if (!raw) return 'VITE_SERVER_URL is not set';
  try {
    const url = new URL(/:\/\//.test(raw) ? raw : `https://${raw}`);
    if (!/^(https?|wss?):$/.test(url.protocol)) return `VITE_SERVER_URL must start with https:// (got "${raw}")`;
  } catch {
    return `VITE_SERVER_URL is not a valid URL (got "${raw}")`;
  }
  return null;
}

function checkServerUrl(value) {
  const problem = serverUrlProblem(value);
  if (!problem) return;
  const effect = 'Without it the game cannot reach the server: the password screen stays locked and nobody can play.';
  if (process.env.VERCEL) {
    throw new Error(`${problem}. ${effect}\nFix: Vercel → your project → Settings → Environment Variables → add ` +
      'VITE_SERVER_URL = your Render URL (https://<service>.onrender.com), then redeploy. See DEPLOY.md.');
  }
  console.warn(`\n[airblops] ${problem}. ${effect}\n`);
}

export default defineConfig(({ command, mode }) => {
  const single = mode === 'single';
  if (command === 'build') checkServerUrl(loadEnv(mode, process.cwd(), 'VITE_').VITE_SERVER_URL);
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
