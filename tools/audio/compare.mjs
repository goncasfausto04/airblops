/**
 * Combat and zombie sounds before and after a change, side by side: renders each gun (your own single shot, your
 * own burst at its real rate, someone else's at 12 m and 50 m) plus reloads, bolts, busy mixes and zombie cues, with
 * audio/ as it was at a git ref and as it is now, prints their levels, and writes index.html to play them.
 *
 *   node audio/compare.mjs [ref] [outdir]       default HEAD and tools/out/audio-compare
 *
 * An absolute path to a saved audio/ directory also works in place of a git ref.
 * ONLY=<regexp> renders only the matching rows (ONLY='one shot|Reload'). ONLY=Space
 * tests direction, cover and reflections with identical source takes and matched playback levels.
 * ONLY='Steps|Movement|Impact|Melee|Frag|Mix' covers contact sounds and the full-volume mix.
 * Needs ffmpeg for the loudness (LUFS); serve the folder with any static server to listen.
 */
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { openGame, outDir, GAME_URL } from '../lib/game.mjs';

const ref = process.argv[2] || 'HEAD';
const dir = outDir('audio-compare', process.argv[3]);
fs.mkdirSync(dir, { recursive: true });
const root = new URL('../../', import.meta.url).pathname;
const old = (f) => {
  try {
    return ref.startsWith('/') ? fs.readFileSync(ref + '/' + f)
      : execFileSync('git', ['show', `${ref}:client/src/audio/${f}`], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return null; }
};
// Resolve Vite's inline imports from the same revision as the sound code.
const recordings = old('recordings.js')?.toString().replace(/import (\w+) from '\.\/(clips\/\w+\.wav)\?inline';/g,
  (_, id, path) => `const ${id} = 'data:audio/wav;base64,${old(path).toString('base64')}';`);
const before = { sfx: old('sfx.js')?.toString(), shots: old('gunshots.js')?.toString(), space: old('space.js')?.toString(), foley: old('foley.js')?.toString(), recordings };
if (!before.sfx) throw Error('Missing audio/sfx.js at ' + ref);

const LEAD = 1;   // s first with one faint click in it: the compressor starts closed and opens only while something plays (cut from the files)
const GUNS = [['M4A1', 'rifle', 0, 0.082], ['M4A1-S', 'rifle', 1, 0.092], ['AUG', 'bullpup', 0, 0.088], ['AUG suppressed', 'bullpup', 1, 0.088], ['G3', 'battle', 0, 0.12], ['G3 suppressed', 'battle', 1, 0.12], ['SCAR-H', 'scar', 0, 0.108], ['SCAR-H suppressed', 'scar', 1, 0.108], ['MP5K', 'smg', 0, 0.066], ['UMP45', 'ump', 0, 0.105], ['UMP45 suppressed', 'ump', 1, 0.105], ['PP-Bizon', 'bizon', 0, 0.084], ['PP-Bizon suppressed', 'bizon', 1, 0.084], ['M249', 'lmg', 0, 0.074], ['Negev', 'negev', 0, 0.063], ['Negev suppressed', 'negev', 1, 0.063], ['AWP', 'sniper', 0, 1.25], ['Kar98k', 'boltrifle', 0, 0.91], ['Kar98k suppressed', 'boltrifle', 1, 0.91],
  ['M870', 'shotgun', 0, 0.82], ['SPAS-12', 'autoshotgun', 0, 0.3], ['SPAS-12 suppressed', 'autoshotgun', 1, 0.3], ['Desert Eagle', 'magnum', 0, 0.3], ['USP', 'pistol', 0, 0.14], ['USP suppressed', 'pistol', 1, 0.14],
  ['Glock 17', 'glock', 0, 0.11], ['Glock suppressed', 'glock', 1, 0.11], ['Five-seveN', 'fiveseven', 0, 0.125], ['Five-seveN suppressed', 'fiveseven', 1, 0.125], ['Zephyr', 'ion', 0, 0.22]];
const rows = [];
for (const [name, kind, sup, rate] of GUNS) {
  const shots = rate > 0.5 ? 2 : rate > 0.12 ? 4 : 12;
  const shot = (pos, n = 1) => Array.from({ length: n }, (_, i) => ['shot', { kind, suppressed: !!sup, pos, volume: pos ? 0.9 : 1, important: true, delay: LEAD + i * rate }]);
  const apron = { map: 'aeroporto' };
  rows.push([name, 'one shot', shot(null), apron], [name, `${shots} shots`, shot(null, shots)],
    [name, 'in the A350', [['shot', { ...shot(null)[0][1], indoor: true }]], { ...apron, indoor: true }],
    [name, 'at 12 m', shot([0, 1.6, -12]), apron], [name, 'at 50 m', shot([0, 1.6, -50]), apron]);
}
const seq = (...a) => a.map(([s, delay, kind, surface]) => [s, { kind, surface, delay: LEAD + delay }]);
rows.push(['Mix', 'two explosions and the M249', [['explosion', { pos: [0, 1.6, -3], important: true, delay: LEAD }], ['explosion', { pos: [2, 1.6, -3], important: true, delay: LEAD + 0.1 }], ...rows.find((r) => r[0] === 'M249' && /shots/.test(r[1]))[2]]]);
rows.push(['Mix', 'Kaboom', seq(['pu_kaboom', 0])],
  ['Mix', 'chain kill', seq(['kill', 0], ['kill', 0], ['kill', 0.04], ['kill', 0.08])]);
for (const type of ['z_climb', 'z_rise', 'z_groan']) {
  rows.push(['Zombies', type, [[type, { pos: [0, 1.6, -6], delay: LEAD }]]]);
}
// Progress cues from player.js, starting at the first audible movement.
for (const [name, kind, length, end] of [['M4A1', 'rifle', 2.45, 'charge'], ['USP', 'pistol', 1.85, 'slide_rel'],
  ['AUG', 'bullpup', 2.8, 'charge'], ['G3', 'battle', 3, 'charge'], ['MP5K', 'smg', 2.15, 'charge'], ['UMP45', 'ump', 2.35, 'charge'], ['PP-Bizon', 'bizon', 2.95, 'charge'], ['Glock 17', 'glock', 1.7, 'slide_rel'],
  ['Desert Eagle', 'magnum', 2.15, 'slide_rel'], ['Zephyr', 'ion', 2.6, 'slide_rel'], ['M249', 'lmg', 4.6, 'charge'], ['Negev', 'negev', 5.6, 'charge']]) {
  const belt = kind === 'lmg' || kind === 'negev', start = belt ? 0.08 : 0.2;
  const sequence = [[0.2, 'mag_out'], [0.58, 'mag_in'], [belt ? 0.827 : 0.74, end]];
  if (belt) { sequence.unshift([0.08, 'cover_up']); sequence.splice(3, 0, [0.71, 'cover_down']); }
  const sounds = seq(...sequence.map(([at, type]) => [type, (at - start) * length, kind]));
  if (kind === 'ion') sounds.pop();
  rows.push(['Reload', name + ' from empty', sounds]);
}
rows.push(['Reload', 'M870 shells', seq(['shell_in', 0], ['shell_in', 0.48], ['pump', 1.18])],
  ['Bolt', 'AWP', seq(['bolt_up', 0], ['bolt_back', 0.15], ['bolt_fwd', 0.4])],
  ['Dry', 'pistol, rifle, Zephyr', seq(['dry', 0, 'pistol'], ['dry', 0.55, 'rifle'], ['dry', 1.1, 'ion'])],
  ['Casings', 'concrete, metal, wood, glass, fabric', seq(...['concrete', 'metal', 'wood', 'glass', 'fabric'].map((s, i) => ['shell_drop', i * 0.5, 'rifle', s]))],
  ['Casings', 'pistol, sniper, shotgun', seq(...['pistol', 'sniper', 'shell'].map((k, i) => ['shell_drop', i * 0.5, k, 'concrete']))]);
rows.push(['Zephyr', 'wall hit at 9 m', [['shot', { kind: 'ion', delay: LEAD }], ['ion_burst', { pos: [0, 1.6, -9], delay: LEAD + 0.15 }]]]);

// A controlled path for each pair. The room probe here is fixed so the same
// recording works offline. audio/space.mjs checks the actual map geometry.
const cue = (type, at, z, extra = {}) => [type, { delay: LEAD + at, pos: [0, 1.6, z], ...extra }];
const direction = (z, at) => [
  cue('footstep', at, z, { surface: 'metal', volume: 0.32 }),
  cue('z_swipe', at + 0.25, z), cue('shot', at + 0.6, z, { kind: 'pistol' })
];
rows.push(['Space', 'Ahead then behind', [...direction(-4, 0), ...direction(4, 1.65)], { map: 'aeroporto' }]);
rows.push(['Space', 'Clear then through a wall', [
  cue('z_groan', 0, -5), cue('nade_bounce', 0.95, -5),
  cue('z_groan', 1.7, -5), cue('nade_bounce', 2.65, -5)
], { map: 'aeroporto', wallAt: LEAD + 1.7 }]);
for (const [name, map, indoor] of [['Apron', 'aeroporto', false], ['A350 cabin', 'aeroporto', true],
  ['Bridge deck', 'ponte', false], ['Office', 'escritorio', true], ['Oriente platform', 'oriente', false]]) {
  rows.push(['Space', name, [cue('nade_bounce', 0, -3), cue('shot', 0.55, -4, { kind: 'rifle', indoor }),
    cue('shot', 1.5, -4, { kind: 'rifle', indoor })], { map, indoor }]);
}

// Movement and impact tests use gameplay levels before matching playback.
// The real stride is measured in match/movement.mjs.
const floorTypes = ['concrete', 'wood', 'metal', 'glass', 'fabric'];
const event = (type, delay, opts = {}) => [type, { delay: LEAD + delay, ...opts }];
for (const surface of floorTypes) {
  const local = (speed, gap, count) => Array.from({ length: count }, (_, i) =>
    event('footstep', gap * i, { surface, volume: speed ? 0.15 : 0.09, sprint: speed }));
  rows.push(['Steps', surface + ' walk', local(false, 0.31, 5)],
    ['Movement', surface + ' slide and landing', [event('slide', 0, { surface }), event('land', 1, { surface })]],
    ['Impacts', surface, Array.from({ length: 4 }, (_, i) => event('impact', i * 0.24, { surface, volume: 0.16, ricochet: true }))]);
  if (surface === 'concrete') rows.push(['Steps', 'sprint', local(true, 0.205, 8)]);
}
rows.push(['Movement', 'crawl, jump and landing', [
  event('footstep', 0, { crawl: true, volume: 0.038 }), event('footstep', 0.49, { crawl: true, volume: 0.038 }),
  event('jump', 1.1), event('land', 1.8)
]], ['Steps', 'other player from left to right', Array.from({ length: 7 }, (_, i) =>
  event('footstep', i * 0.3, { surface: 'wood', pos: [i * 1.6 - 4.8, 0, -3], volume: 0.26 }))],
['Impacts', 'glass, then three panes', [0, 1, 1.01, 1.02].map((t) => cue('glass', t, -4))],
['Impacts', 'near miss on each side', [-1, 1].map((x, i) => event('whiz', 0.56 * i, { pos: [x, 1.6, 0] }))],
['Melee', 'knife, light and heavy', [event('knife_slash', 0), event('knife_hit', 0.13), event('knife_slash', 0.76, { heavy: true }), event('knife_hit', 1.02)]],
['Melee', 'knife inspection', seq(['knife_inspect', 0])],
['Melee', 'shuriken on wood and metal', [event('shuriken', 0), event('shuriken_hit', 0.21, { surface: 'wood' }),
  event('shuriken', 0.82), event('shuriken_hit', 1.03, { surface: 'metal' })]],
['Frag', 'pin and release', seq(['nade_pin', 0], ['nade_throw', 0.22])],
['Frag', 'concrete, wood, metal, glass, fabric', floorTypes.map((surface, i) => cue('nade_bounce', 0.43 * i, -3, { surface }))],
['Frag', 'blast at 6 m', [cue('explosion', 0, -6)]],
['Frag', 'throw to detonation', [event('nade_pin', 0), event('nade_throw', 0.22), cue('nade_bounce', 0.89, -6),
  cue('nade_bounce', 1.35, -8, { volume: 0.18 }), cue('explosion', 2.32, -9)]],
['Mix', 'steps during gunfire', [
  ...Array.from({ length: 8 }, (_, i) => event('footstep', 0.3 * i, { surface: 'concrete', pos: [i * 1.4 - 4.9, 0, -2], volume: 0.26 })),
  ...Array.from({ length: 6 }, (_, i) => event('shot', 0.38 + i * 0.082, { kind: 'rifle', pos: [6, 1.6, -13], volume: 0.9 })),
  cue('explosion', 1.33, -14)
]],
['Mix', 'steps through breaking glass', [cue('glass', 0, -5), cue('glass', 0.01, -5),
  ...Array.from({ length: 5 }, (_, i) => event('footstep', 0.15 + i * 0.28, { surface: 'metal', pos: [2, 0, -3], volume: 0.32 })),
  cue('nade_bounce', 0.8, -4), cue('explosion', 1.76, -6)]]);

const only = process.env.ONLY && new RegExp(process.env.ONLY);

const { browser, page, errors } = await openGame({ start: false });
const render = (events, which, n, scene) => page.evaluate(async ({ events, src, n, base, scene }) => {
  const Real = window.AudioContext, random = Math.random;
  let made;
  window.AudioContext = function OfflineStandIn() { return (made = new OfflineAudioContext(2, 44100 * 5, 44100)); };
  try {
    const url = (code) => URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    let at = `/src/audio/sfx.js?compare=${n}`;
    if (src) {
      let code = src.sfx.replace("'../core/config.js'", `'${base}/src/core/config.js'`);
      if (src.shots) code = code.replace("'./gunshots.js'", `'${url(src.shots)}'`);
      if (src.foley) code = code.replace("'./foley.js'", `'${url(src.foley)}'`);
      if (src.space) code = code.replace("'./space.js'", `'${url(src.space)}'`);
      if (src.recordings) code = code.replace("'./recordings.js'", `'${url(src.recordings)}'`);
      else if (events[0][0] === 'mag_out' && events[0][1].kind === 'ion') {
        events.push(['slide_rel', { delay: 1 + 0.54 * 2.6 }]);   // formerly treated as a pistol
      }
      // A grenade used the knife swing until it got its own release cue.
      if (!src.sfx.includes("'nade_throw'")) {
        for (const event of events) if (event[0] === 'nade_throw') event[0] = 'knife_slash';
      }
      at = url(code);
    }
    const { Sfx } = await import(at);
    let seed = 41, muffled = false;
    if (scene) {
      // Synchronous offline setup only. Restore the page RNG before rendering.
      Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      Sfx.setWorld?.({ mapId: () => scene.map, shotSpace: () => ({ indoor: scene.indoor, muffled }) });
    }
    Sfx.setListener({ x: 0, y: 1.6, z: 0 }, 0);
    Sfx.unlock();
    if (!scene && events.filter(([type]) => type === 'shot').length > 1) await new Promise((r) => setTimeout(r, 2500));   // let every take of each gun render
    Sfx.setVolume(1);
    Sfx.play('switch');
    for (const [type, o] of events) {
      const pos = o.pos ? { x: o.pos[0], y: o.pos[1], z: o.pos[2] } : null;
      if (scene) seed = 145;
      muffled = o.delay >= scene?.wallAt;
      Sfx.play(type, { ...o, pos });
    }
    Math.random = random;
    const buf = await made.startRendering();
    const a = buf.getChannelData(0), b = buf.getChannelData(1), pcm = new Float32Array(a.length * 2);
    for (let i = 0; i < a.length; i++) { pcm[2 * i] = a[i]; pcm[2 * i + 1] = b[i]; }
    const bytes = new Uint8Array(pcm.buffer, 2 * 4 * 42000);   // (the lead-in, cut)
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  } finally { window.AudioContext = Real; Math.random = random; }
}, { events, scene, src: which === 'old' ? before : null, n, base: GAME_URL });

/** Peak, loudest moment (LUFS over 400 ms) and the share of energy at 2-5 kHz (harsh) and under 200 Hz (thump). */
function measure(raw, wav) {
  const file = `${dir}/${wav}`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '44100', '-ac', '2', '-i', '-', '-c:a', 'pcm_s16le', file], { input: raw });
  const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const ff = (af) => spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', af, '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const loud = Math.max(...[...ff('ebur128').matchAll(/ M:\s*(-?[\d.]+)/g)].map((m) => +m[1]));
  const rms = (af) => +(/RMS level dB: (-?[\d.]+)/.exec(ff(`${af}astats=measure_perchannel=none`))?.[1] ?? -99);
  const all = rms('');
  return { peak, loud, harsh: rms('highpass=f=2000,highpass=f=2000,lowpass=f=5000,lowpass=f=5000,') - all, low: rms('lowpass=f=200,lowpass=f=200,') - all };
}

const html = [];
let n = 0, last = '';
console.log('sound'.padEnd(32), 'peak old/new   loudest LUFS     2-5 kHz dB       <200 Hz dB');
for (const [name, what, events, scene] of rows) {
  if (only && !only.test(`${name}, ${what}`)) continue;
  const m = {}, files = {};
  for (const which of ['old', 'new']) {
    files[which] = `${name}-${what}-${which}.wav`.replace(/[^\w.-]+/g, '_').toLowerCase();
    m[which] = measure(Buffer.from(await render(events, which, n++, scene), 'base64'), files[which]);
  }
  const p = (k, d = 1) => `${m.old[k].toFixed(d)} / ${m.new[k].toFixed(d)}`.padEnd(16);
  console.log(`${name}, ${what}`.padEnd(32), p('peak', 2).padEnd(14), p('loud'), p('harsh'), p('low'));
  if (name !== last) html.push(`<h2>${name}</h2>`);
  last = name;
  const level = (key) => name !== 'Mix' ? 10 ** ((Math.min(m.old.loud, m.new.loud) - m[key].loud) / 20) : 1;
  html.push(`<div><span>${what}</span><button data-level="${level('old')}" data-f="${files.old}">Old</button><button class="new" data-level="${level('new')}" data-f="${files.new}">New</button></div>`);
}
fs.writeFileSync(`${dir}/index.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sounds, old and new</title>
<style>body{font:16px system-ui;background:#14181d;color:#e8ecf0;max-width:560px;margin:32px auto;padding:0 16px}h2{font-size:18px;margin:26px 0 8px}div{display:flex;gap:8px;align-items:center;margin:6px 0}span{flex:1;color:#aab4be}
button{font:inherit;min-width:84px;padding:8px 14px;border:1px solid #46515c;border-radius:6px;background:#222931;color:inherit;cursor:pointer}button.new{background:#24577f;border-color:#3b7cae}button:focus-visible{outline:2px solid #fff}button.on{box-shadow:0 0 0 2px #f2c14e}</style>
<h1>Sounds, old and new</h1><p>Rendered through the game's own audio. Pairs match their loudest 400 ms. Mix uses full game volume. Lower your volume before starting.</p>${html.join('\n')}
<script>let a,b;document.onclick=(e)=>{const t=e.target;if(!t.dataset.f)return;a?.pause();b?.classList.remove('on');if(t===b){b=null;return}b=t;t.classList.add('on');a=new Audio(t.dataset.f);a.volume=Number(t.dataset.level);a.onended=()=>{t.classList.remove('on');b=null};a.play()}</script></html>`);
console.log(`in ${dir}`, errors.length ? { errors } : '');
await browser.close();
if (errors.length) process.exitCode = 1;
