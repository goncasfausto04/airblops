/**
 * Local development: runs the server (port 8787, auto-restart on changes) and the
 * Vite dev server (http://localhost:5173) pointed at it. Ctrl+C stops both.
 *
 *   npm run dev        (from the repository root, after `npm run setup`)
 */
import { spawn } from 'node:child_process';

const SERVER_PORT = 8787;
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const children = [
  spawn(npm, ['run', 'dev', '--prefix', 'server'], {
    stdio: 'inherit', shell: process.platform === 'win32',
    env: { ...process.env, PORT: String(SERVER_PORT) }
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
