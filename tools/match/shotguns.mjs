/**
 * What a shotgun's blast is worth: each gun with pellets fired many times (worked out, not played) at the chest of a
 * soldier standing face on, at each distance, by the live game's own hit boxes, spread and falloff.
 *
 *   node match/shotguns.mjs [json]     json: other numbers to try, e.g. '{"m870":{"damage":20,"spreadHip":0.05}}'
 *
 * Prints, from the hip and aimed: the average damage, how many blasts kill 100 health outright and how many kill in
 * two; then the seconds each takes to kill beside the automatic guns with every bullet on the body. Exits 1 if a
 * shotgun is not the quickest up close (3 m), or on a page error.
 */
import { openGame } from '../lib/game.mjs';

const { browser, page, errors, threeUrl } = await openGame({ map: 'aeroporto', start: false });
const res = await page.evaluate(async (threeUrl, over) => {
  const THREE = await import(threeUrl);
  const { Characters } = await import('/src/characters/characters.js');
  const { Config } = window.airblops, man = Characters.create('A', 'm4a1', 0), boxes = [];
  man.updateMatrixWorld(true);
  man.traverse((o) => { if (o.userData.hitZone) boxes.push(o); });
  const ray = new THREE.Raycaster(), eye = new THREE.Vector3(), dir = new THREE.Vector3(), N = 600, rows = [], auto = [];
  for (const g of Object.values(Config.WEAPONS)) {
    if (!g.pellets) { if (g.auto && g.magSize > 10) auto.push([g.name, Math.ceil(100 / g.damage - 1e-6) * g.fireRate - g.fireRate]); continue; }
    const w = { ...g, ...over?.[g.id] };
    for (const [how, spread] of [['hip', w.spreadHip], ['aimed', w.spreadAds]]) for (const d of [2, 3, 5, 7, 9, 12, 16, 22]) {
      const all = [];
      eye.set(0, 1.62, -d);
      const pitch = Math.atan2(1.25 - 1.62, d), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, Math.PI, 0, 'YXZ'));
      for (let n = 0; n < N; n++) {
        let dmg = 0;
        for (let i = 0; i < w.pellets; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread;
          ray.set(eye, dir.set(Math.cos(a) * r, Math.sin(a) * r, -1).normalize().applyQuaternion(turn));
          const hit = ray.intersectObjects(boxes, false)[0];
          if (hit) dmg += Config.damageAt(w, hit.distance) * ({ head: w.headMult, limb: w.limbMult ?? 0.8 }[hit.object.userData.hitZone] ?? 1);
        }
        all.push(Math.round(dmg));
      }
      const one = all.filter((x) => x >= 100).length / N, two = all.filter((x, i) => x + all[(i + 1) % N] >= 100).length / N;
      rows.push({ name: w.name, how, d, avg: Math.round(all.reduce((s, x) => s + x, 0) / N), one, two, rate: w.fireRate });
    }
  }
  return { rows, auto };
}, threeUrl, process.argv[2] ? JSON.parse(process.argv[2]) : null);

const pc = (x) => `${Math.round(x * 100)}%`.padStart(4);
for (const r of res.rows) console.log(`${r.name.padEnd(8)} ${r.how.padEnd(5)} ${String(r.d).padStart(2)} m  average ${String(r.avg).padStart(3)}   one blast kills ${pc(r.one)}   two ${pc(r.two)}`);
const quickest = Math.min(...res.auto.map((a) => a[1]));
console.log('automatics, every bullet on the body:', res.auto.map(([n, t]) => `${n} ${t.toFixed(2)} s`).join(', '));
let bad = 0;
for (const r of res.rows.filter((x) => x.d === 3)) {
  const mean = (1 - r.one) * r.rate, ok = mean < quickest;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${r.name} ${r.how} at 3 m: ${mean.toFixed(2)} s on average (quickest automatic ${quickest.toFixed(2)} s)`);
}
console.log(errors.length ? errors.slice(0, 5) : 'no page errors');
await browser.close();
process.exit(bad || errors.length ? 1 : 0);
