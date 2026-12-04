/**
 * Local development: runs the server (port 8787, auto-restart on changes) and the
 * Vite dev server (http://localhost:5173) pointed at it. Ctrl+C stops both.
 *
 *   npm run dev        (from the repository root, after `npm run setup`)
 *
 * The server needs GAME_PASSWORD. It is read from server/.env (git-ignored; copy
 * server/.env.example) unless it is already set in the environment.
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
if (!process.env.GAME_PASSWORD?.trim()) {
  console.error('GAME_PASSWORD is not set. Copy server/.env.example to server/.env and fill it in.');
  process.exit(1);
}

// The client never needs the password (Vite only exposes VITE_* anyway); keep it out of its environment.
const clientEnv = { ...process.env, VITE_SERVER_URL: `http://localhost:${SERVER_PORT}` };
delete clientEnv.GAME_PASSWORD;

const children = [
  spawn(npm, ['run', 'dev', '--prefix', 'server'], {
    stdio: 'inherit', shell: process.platform === 'win32',
    env: { ...process.env, PORT: String(SERVER_PORT) }
  }),
  spawn(npm, ['run', 'dev', '--prefix', 'client'], {
    stdio: 'inherit', shell: process.platform === 'win32',
    env: clientEnv
  })
];

const stop = () => children.forEach((c) => c.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach((c) => c.on('exit', (code) => { if (code) { console.error(`a dev process exited with code ${code}`); stop(); } }));
