/**
 * The Zephyr alive: strips of it fired at a wall (flash, bolt, burst), through an empty reload (the lights and the
 * fan) and aimed, plain and as a Mk II, in a zombies game at night.
 *
 *   AIRBLOPS_URL=http://localhost:5181 node viewmodel/zephyr.mjs [outdir] [quality] [map] [mode]     (HIGH, ponte, ZM)
 *
 * Exits 1 when the fan stands still, the flash or the bolt never shows, the tube doesn't go dark in a reload
 * or light again after it, the bolt outlives its landing, or on a page error.
 */
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const out = outDir('zephyr', process.argv[2]), quality = process.argv[3] || 'HIGH', map = process.argv[4] || 'ponte', mode = process.argv[5] || 'ZM';
fs.mkdirSync(out, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const { browser, page, errors } = await openGame({ map, mode, quality });
await page.evaluate((zm) => { const A = window.airblops; A.Player.setGod(true); if (zm) { A.S.admin.freeze = true; A.Horde.reset(); } }, mode === 'ZM');
await sleep(mode === 'ZM' ? 5000 : 500);

/** Runs `act`, then keeps a small picture and the gun's state at each of `at` (seconds), inside the game's own loop. */
const strip = (name, act, at) => page.evaluate(async ({ name, act, at }) => {
  const A = window.airblops, P = A.S.player, canvas = A.S.three.renderer.domElement, real = window.requestAnimationFrame, frames = [], states = [];
  const parts = () => { let m = null; A.S.three.vmScene.traverse((o) => { if (o.userData.parts) m = o.userData.parts; }); return m; };
  if (act === 'fire') { P.fireCooldown = 0; A.Player.setFiring(true); }
  if (act === 'reload') { P.slots[P.activeSlot].mag = 0; Object.assign(P, { reloading: true, reloadEmpty: true, reloadFlags: {}, reloadDuration: 2.6, reloadTimer: 2.6 }); }
  const t0 = performance.now(), want = [...at];
  await new Promise((done) => {
    window.requestAnimationFrame = (cb) => real.call(window, (t) => {
      cb(t);
      const u = (performance.now() - t0) / 1000, p = parts();
      let bolts = 0; A.S.three.scene.traverse((o) => { if (o.name === 'ion_bolt' && o.visible) bolts++; });
      states.push({ u, turn: p.fan.rotation.z, lit: p.ion.lit.emissiveIntensity, flash: p.flash.visible, bolts, spark: p.spark.scale.x });
      if (u >= want[0]) {
        want.shift();
        const c = document.createElement('canvas'); c.width = 800; c.height = 450; c.getContext('2d').drawImage(canvas, 0, 0, 800, 450);
        frames.push([`${name}-${String(frames.length).padStart(2, '0')}`, c.toDataURL('image/jpeg', 0.92)]);
      }
      if (!want.length) done();
    });
  });
  A.Player.setFiring(false);
  window.requestAnimationFrame = real;
  return { frames, states };
}, { name, act, at });

for (const up of [false, true]) {
  const tag = up ? 'mk2' : 'own';
  await page.evaluate((up) => { const A = window.airblops; A.Player.adminGive('zephyr', up); A.S.player.yaw = Math.PI / 2 + 0.6; A.S.player.pitch = 0.05; }, up);
  await sleep(1500);
  const run = async (name, act, at) => {
    const r = await strip(`${tag}-${name}`, act, at);
    r.frames.forEach(([n, url]) => fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(url.split(',')[1], 'base64')));
    return r.states;
  };
  const rest = await run('rest', 'none', [0.2, 0.4]);
  check(rest[0].turn !== rest[rest.length - 1].turn, `${tag}: the fan turns at rest`);
  const shot = await run('fire', 'fire', [0, 0.03, 0.06, 0.1, 0.15, 0.2, 0.3, 0.45, 3]);
  await page.evaluate(() => { window.airblops.S.player.pitch = -0.16; });   // the road, near enough to see the burst
  await sleep(400);
  await run('burst', 'fire', [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.36, 0.44, 0.52, 3]);
  await page.evaluate(() => { window.airblops.S.player.pitch = 0.05; });
  check(shot.some((s) => s.flash), `${tag}: the flash shows`);
  check(shot.some((s) => s.bolts), `${tag}: the bolt flies`);
  check(!shot[shot.length - 1].bolts, `${tag}: no bolt left behind`);
  const load = await run('reload', 'reload', [0.3, 0.6, 0.85, 1.1, 1.4, 1.56, 1.7, 2.1, 3]);
  const low = Math.min(...load.map((s) => s.lit)), end = load[load.length - 1].lit;
  check(low < 0.06 && end > 0.4, `${tag}: the tube goes dark in a reload (${low.toFixed(2)}) and lights again (${end.toFixed(2)})`);
  await page.evaluate(() => window.airblops.Player.setAds(true));
  await sleep(700);
  await run('aim', 'fire', [0, 0.03, 0.06, 0.1, 0.2, 0.8]);
  await page.evaluate(() => window.airblops.Player.setAds(false));
  await sleep(400);
}
if (errors.length) { bad++; console.log(errors.slice(0, 5)); }
await browser.close();
console.log(`pictures in ${out}`);
process.exit(bad ? 1 : 0);
