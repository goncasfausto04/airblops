/**
 * Combat and zombie sounds before and after a change, side by side: renders each gun (your own single shot, your
 * own burst at its real rate, someone else's at 12 m and 50 m) plus reloads, bolts, busy mixes and zombie cues, with
 * audio/ as it was at a git ref and as it is now, prints their levels, and writes index.html to play them.
 *
 *   node audio/compare.mjs [ref] [outdir]       default HEAD and tools/out/audio-compare
 *
 * ONLY=<regexp> renders only the matching rows (ONLY='one shot|Reload').
 * Needs ffmpeg for the loudness (LUFS); serve the folder with any static server to listen.
 */
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { openGame, outDir, GAME_URL } from '../lib/game.mjs';

const ref = process.argv[2] || 'HEAD';
const dir = outDir('audio-compare', process.argv[3]);
fs.mkdirSync(dir, { recursive: true });
const root = new URL('../../', import.meta.url).pathname;
const old = (f) => { try { return execFileSync('git', ['show', `${ref}:client/src/audio/${f}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return null; } };
const before = { sfx: old('sfx.js'), shots: old('gunshots.js') };

const LEAD = 1;   // s first with one faint click in it: the compressor starts closed and opens only while something plays (cut from the files)
const GUNS = [['M4A1', 'rifle', 0, 0.082], ['M4A1-S', 'rifle', 1, 0.092], ['AUG', 'bullpup', 0, 0.088], ['AUG suppressed', 'bullpup', 1, 0.088], ['MP5K', 'smg', 0, 0.066], ['M249', 'lmg', 0, 0.074], ['AWP', 'sniper', 0, 1.25],
  ['M870', 'shotgun', 0, 0.82], ['Desert Eagle', 'magnum', 0, 0.3], ['USP', 'pistol', 0, 0.14], ['USP suppressed', 'pistol', 1, 0.14],
  ['Glock 17', 'glock', 0, 0.11], ['Glock suppressed', 'glock', 1, 0.11]];
const rows = [];
for (const [name, kind, sup, rate] of GUNS) {
  const shots = rate > 0.5 ? 2 : rate > 0.12 ? 4 : 12;
  const shot = (pos, n = 1) => Array.from({ length: n }, (_, i) => ['shot', { kind, suppressed: !!sup, pos, volume: pos ? 0.9 : 1, important: true, delay: LEAD + i * rate }]);
  rows.push([name, 'one shot', shot(null)], [name, `${shots} shots`, shot(null, shots)], [name, 'at 12 m', shot([0, 1.6, -12])], [name, 'at 50 m', shot([0, 1.6, -50])]);
}
const seq = (...a) => a.map(([s, delay]) => [s, { delay: LEAD + delay }]);
rows.push(['Mix', 'two explosions and the M249', [['explosion', { pos: [0, 1.6, -3], important: true, delay: LEAD }], ['explosion', { pos: [2, 1.6, -3], important: true, delay: LEAD + 0.1 }], ...rows.find((r) => r[0] === 'M249' && /shots/.test(r[1]))[2]]]);
rows.push(['Mix', 'Kaboom', seq(['pu_kaboom', 0])],
  ['Mix', 'chain kill', seq(['kill', 0], ['kill', 0], ['kill', 0.04], ['kill', 0.08])]);
for (const type of ['z_climb', 'z_rise', 'z_groan']) {
  rows.push(['Zombies', type, [[type, { pos: [0, 1.6, -6], delay: LEAD }]]]);
}
rows.push(['Reload', 'rifle, from empty', seq(['mag_out', 0], ['mag_in', 0.6], ['charge', 1.1])], ['Reload', 'pistol, from empty', seq(['mag_out', 0], ['mag_in', 0.5], ['slide_rel', 0.9])],
  ['Reload', 'shotgun shells', seq(['shell_in', 0], ['shell_in', 0.5], ['pump', 1])], ['Bolt', 'AWP', seq(['bolt_up', 0], ['bolt_back', 0.15], ['bolt_fwd', 0.4])]);

const only = process.env.ONLY && new RegExp(process.env.ONLY);

const { browser, page, errors } = await openGame({ start: false });
const render = (events, which, n) => page.evaluate(async ({ events, src, n, base }) => {
  const Real = window.AudioContext;
  let made;
  window.AudioContext = function OfflineStandIn() { return (made = new OfflineAudioContext(2, 44100 * 5, 44100)); };
  try {
    const url = (code) => URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    let at = `/src/audio/sfx.js?compare=${n}`;
    if (src) {
      let code = src.sfx.replace("'../core/config.js'", `'${base}/src/core/config.js'`);
      if (src.shots) code = code.replace("'./gunshots.js'", `'${url(src.shots)}'`);
      at = url(code);
    }
    const { Sfx } = await import(at);
    Sfx.setListener({ x: 0, y: 1.6, z: 0 }, 0);
    Sfx.unlock();
    await new Promise((r) => setTimeout(r, 2500));   // let every take of each gun render
    Sfx.setVolume(1);
    Sfx.play('switch');
    for (const [type, o] of events) Sfx.play(type, { ...o, pos: o.pos ? { x: o.pos[0], y: o.pos[1], z: o.pos[2] } : null });
    const buf = await made.startRendering();
    const a = buf.getChannelData(0), b = buf.getChannelData(1), pcm = new Float32Array(a.length * 2);
    for (let i = 0; i < a.length; i++) { pcm[2 * i] = a[i]; pcm[2 * i + 1] = b[i]; }
    const bytes = new Uint8Array(pcm.buffer, 2 * 4 * 42000);   // (the lead-in, cut)
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  } finally { window.AudioContext = Real; }
}, { events, src: which === 'old' ? before : null, n, base: GAME_URL });

/** Peak, loudest moment (LUFS over 400 ms) and the share of energy at 2-5 kHz (harsh) and under 200 Hz (thump). */
function measure(raw, wav) {
  const file = `${dir}/${wav}`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '44100', '-ac', '2', '-i', '-', '-c:a', 'pcm_s16le', file], { input: raw });
  const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const ff = (af) => spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', af, '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const loud = Math.max(...[...ff('ebur128').matchAll(/ M:\s*(-?[\d.]+)/g)].map((m) => +m[1]));
  const rms = (af) => +(/RMS level dB: (-?[\d.]+|-inf)/.exec(ff(`${af}astats=measure_perchannel=none`))?.[1] ?? -99);
  const all = rms('');
  return { peak, loud, harsh: rms('highpass=f=2000,highpass=f=2000,lowpass=f=5000,lowpass=f=5000,') - all, low: rms('lowpass=f=200,lowpass=f=200,') - all };
}

const html = [];
let n = 0, last = '';
console.log('sound'.padEnd(32), 'peak old/new   loudest LUFS     2-5 kHz dB       <200 Hz dB');
for (const [name, what, events] of rows) {
  if (only && !only.test(`${name}, ${what}`)) continue;
  const m = {}, files = {};
  for (const which of ['old', 'new']) {
    files[which] = `${name}-${what}-${which}.wav`.replace(/[^\w.-]+/g, '_').toLowerCase();
    m[which] = measure(Buffer.from(await render(events, which, n++), 'base64'), files[which]);
  }
  const p = (k, d = 1) => `${m.old[k].toFixed(d)} / ${m.new[k].toFixed(d)}`.padEnd(16);
  console.log(`${name}, ${what}`.padEnd(32), p('peak', 2).padEnd(14), p('loud'), p('harsh'), p('low'));
  if (name !== last) html.push(`<h2>${name}</h2>`);
  last = name;
  html.push(`<div><span>${what}</span><button data-f="${files.old}">Old</button><button class="new" data-f="${files.new}">New</button></div>`);
}
fs.writeFileSync(`${dir}/index.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sounds, old and new</title>
<style>body{font:16px system-ui;background:#14181d;color:#e8ecf0;max-width:560px;margin:32px auto;padding:0 16px}h2{font-size:18px;margin:26px 0 8px}div{display:flex;gap:8px;align-items:center;margin:6px 0}span{flex:1;color:#aab4be}
button{font:inherit;min-width:84px;padding:8px 14px;border:1px solid #46515c;border-radius:6px;background:#222931;color:inherit;cursor:pointer}button.new{background:#24577f;border-color:#3b7cae}button:focus-visible{outline:2px solid #fff}button.on{box-shadow:0 0 0 2px #f2c14e}</style>
<h1>Sounds, old and new</h1><p>Rendered through the game's own audio. The level is the game's at full volume.</p>${html.join('\n')}
<script>let a,b;document.onclick=(e)=>{const t=e.target;if(!t.dataset.f)return;a?.pause();b?.classList.remove('on');b=t;t.classList.add('on');a=new Audio(t.dataset.f);a.onended=()=>t.classList.remove('on');a.play()}</script></html>`);
console.log(`in ${dir}`, errors.length ? { errors } : '');
await browser.close();
