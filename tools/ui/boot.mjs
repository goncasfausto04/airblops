/**
 * Opening the game: when the menu shows, and every frame that took too long from the page's first moment, with what ran in it.
 *
 *   node ui/boot.mjs [seconds] [width] [height]     defaults: 20 1920 1080
 *
 * PROFILE=1   name the functions behind each slow frame (Firefox's own profiler: about a tenth slower).
 *             On a production build they are only readable when it was built with `--minify false`
 * TOP=<n>     functions per frame with PROFILE (8); FROM=<ms> TO=<ms> one table for that stretch instead
 * LIMIT=<ms>  what counts as slow (50)
 *
 * Works on the dev server (AIRBLOPS_URL) and on a production build (`vite preview`, see the `verify` skill). A dev server
 * that has just started compiles the modules on the first visit: run it twice. Close other heavy programs first.
 * Exits 1 on a page error, a menu that never shows, or a frame over LIMIT once the menu is up.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import { GAME_URL, sleep } from '../lib/game.mjs';

const [seconds = 20, width = 1920, height = 1080] = process.argv.slice(2).map(Number);
const { PROFILE, TOP = 8, LIMIT = 50, FROM, TO } = process.env;
const file = `${os.tmpdir()}/airblops-boot-${process.pid}.json`;
const env = { ...process.env, ...(PROFILE && {
  MOZ_PROFILER_STARTUP: '1', MOZ_PROFILER_STARTUP_INTERVAL: '1', MOZ_PROFILER_STARTUP_ENTRIES: '20000000',
  MOZ_PROFILER_STARTUP_FEATURES: 'js,stackwalk', MOZ_PROFILER_STARTUP_FILTERS: 'GeckoMain', MOZ_PROFILER_SHUTDOWN: file
}) };
const browser = await puppeteer.launch({ browser: 'firefox', executablePath: process.env.FIREFOX || '/usr/bin/firefox', headless: true, env });
const page = await browser.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.setViewport({ width, height });
await page.evaluateOnNewDocument((limit) => {
  const seen = (window.__boot = { slow: [], menu: 0 });
  let last = performance.now();
  const tick = () => {
    const now = performance.now();
    if (now - last > limit) seen.slow.push([last, now - last]);
    last = now;
    if (!seen.menu && document.getElementById('boot')?.hidden) seen.menu = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}, +LIMIT);
await page.goto(`${GAME_URL}/?debug&server=`, { waitUntil: 'load' });
await sleep(seconds * 1000);
const { origin, menu, slow } = await page.evaluate(() => ({ origin: performance.timeOrigin, ...window.__boot }));
await browser.close();

/** The profile's samples of the page's main thread: [page time, the functions on the stack, innermost first]. */
function samples() {
  let best = null;
  const host = new URL(GAME_URL).host;
  const walk = (p) => {
    for (const t of p.threads || []) { const n = t.stringTable.filter((s) => s.includes(host)).length; if (n > (best?.n || 0)) best = { t, n, start: p.meta.startTime }; }
    (p.processes || []).forEach(walk);
  };
  walk(JSON.parse(fs.readFileSync(file, 'utf8')));
  fs.rmSync(file);
  const { samples: rows, stackTable: stacks, frameTable: frames, stringTable: names } = best.t;
  const label = names.map((s) => { const m = s.match(/^(.*?) \(.*?(?:src\/|deps\/|assets\/)([^?:)]*)[^:]*:(\d+)/); return m && `${m[1]} ${m[2]}:${m[3]}`; });
  return rows.data.map((r) => {
    const on = [];
    for (let s = r[rows.schema.stack]; s !== null && s !== undefined; s = stacks.data[s][stacks.schema.prefix]) {
      const l = label[frames.data[stacks.data[s][stacks.schema.frame]][frames.schema.location]];
      if (l && !on.includes(l)) on.push(l);
    }
    return [r[rows.schema.time] - (origin - best.start), on];
  });
}
const all = PROFILE ? samples() : [];
/** Where the time from a to b went: per function, with what it calls and (in brackets) on its own. */
function ran(a, b, top) {
  const total = {}, self = {};
  let last = a;
  for (const [t, on] of all) {
    if (t < a || t > b) continue;
    const dt = Math.min(50, t - last); last = t;
    on.forEach((n, i) => { total[n] = (total[n] || 0) + dt; if (!i) self[n] = (self[n] || 0) + dt; });
  }
  return Object.entries(total).sort((x, y) => y[1] - x[1]).slice(0, top).map(([n, v]) => `      ${v.toFixed(0).padStart(5)} (${(self[n] || 0).toFixed(0)}) ${n}`).join('\n');
}
const line = ([at, ms]) => `  ${at.toFixed(0).padStart(6)}  ${ms.toFixed(0)} ms${PROFILE && !FROM ? `\n${ran(at, at + ms, +TOP)}` : ''}`;
const late = slow.filter(([at]) => menu && at >= menu);
console.log(`menu after ${menu.toFixed(0)} ms`);
console.log(`while loading, frames over ${LIMIT} ms:\n${slow.filter((s) => !late.includes(s)).map(line).join('\n') || '  none'}`);
console.log(`on the menu, frames over ${LIMIT} ms:\n${late.map(line).join('\n') || '  none'}`);
if (FROM) console.log(ran(+FROM, +TO, +TOP));
if (errors.length) console.log('errors:', errors);
process.exit(errors.length || !menu || late.length ? 1 : 0);
