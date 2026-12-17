/**
 * Local development: runs the server (port 8787, auto-restart on changes) and the
 * Vite dev server (http://localhost:5173) pointed at it. Ctrl+C stops both.
 *
 *   npm run dev        (from the repository root, after `npm run setup`)
 *
 * Optional server settings are read from server/.env (git-ignored; see
 * server/.env.example) unless they are already set in the environment.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SERVER_PORT = 8787;
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

try {
  process.loadEnvFile(fileURLToPath(new URL('../server/.env', import.meta.url)));
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}

const serverEnv = { ...process.env, PORT: String(SERVER_PORT) };
// A fixed key, so logins survive the server's restarts. Only for the local account file, never a real database.
if (!serverEnv.SESSION_SECRET && !serverEnv.DATABASE_URL) serverEnv.SESSION_SECRET = 'airblops-local-development';

const children = [
  spawn(npm, ['run', 'dev', '--prefix', 'server'], {
    stdio: 'inherit', shell: process.platform === 'win32',
    env: serverEnv
  }),
  spawn(npm, ['run', 'dev', '--prefix', 'client'], {
    stdio: 'inherit', shell: process.platform === 'win32',
    env: { ...process.env, VITE_SERVER_URL: `http://localhost:${SERVER_PORT}` }
  })
];

const stop = () => children.forEach((c) => c.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach((c) => c.on('exit', (code) => { if (code) { console.error(`a dev process exited with code ${code}`); stop(); } }));
