/**
 * The zombies' bodies and movement, as contact sheets (round 153): in a singleplayer zombies game on the bridge, with the
 * horde frozen, zombies are posed near the player and photographed by a free camera, brightened so the shapes show.
 *
 *   AIRBLOPS_URL=http://localhost:5180 node match/zlooks.mjs [outdir] [kinds faces walks swings hits falls far]
 *
 *   kinds   the four kinds from the front, side and back      faces   each kind's head close up
 *   walks   each gait through half a stride                    swings  the four swings, before, at and after the blow
 *   hits    shot in the head, body, leg, and stumbling         falls   each fall through its first second, and what is left lying
 *   far     the same body near and far (levels 0 and 1)
 * It also checks that no sole goes under the ground, that planted feet stay put, and that the fallen lie flat.
 * EXPOSURE (default 1.7) brightens; SHEETS=0 only checks.
 */
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const args = process.argv.slice(2), dir = outDir('zlooks', args[0]?.includes('/') ? args.shift() : undefined);
fs.mkdirSync(dir, { recursive: true });
const want = process.env.SHEETS === '0' ? [] : args.length ? args : ['kinds', 'faces', 'walks', 'swings', 'hits', 'falls', 'far'];
const { browser, page, errors, threeUrl } = await openGame({ mode: 'ZM', map: 'ponte', width: 1280, height: 720, quality: process.env.QUALITY || 'HIGH' });
let bad = 0;
const check = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); };
await sleep(2500);
await page.evaluate(async (url, exposure) => {
  const THREE = await import(url), A = window.airblops, P = A.S.player, { renderer, scene } = A.S.three;
  A.S.admin.freeze = true; A.Player.setGod(true); A.Horde.reset();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 300);
  const f = { x: -Math.sin(P.yaw), z: -Math.cos(P.yaw) }, r = { x: -f.z, z: f.x };
  const at = (x, z) => [P.pos.x + r.x * x + f.x * z, P.pos.z + r.z * x + f.z * z];
  /** n zombies of these kinds, the same each time: [{ tier, gait }]. */
  window.cast = (list) => {
    A.Horde.reset();
    return list.map(({ tier, gait, look }) => {
      for (let i = 0; i < 4000; i++) {
        const z = A.Horde.spawn(15, []);
        if (z.tier === tier && (gait === undefined || z.look.style.gait === gait) && (!look || Object.entries(look).every(([k, v]) => z.look[k] === v))) return z.id;
        A.Horde.list.splice(A.Horde.list.indexOf(z), 1);
      }
      throw new Error(`no zombie like ${JSON.stringify({ tier, gait, look })}`);
    });
  };
  window.put = (id, x, z, turn = 0, anim = {}) => {
    const k = A.Horde.byId(id), [px, pz] = at(x, z);
    k.pos.set(px, 0, pz); k.yaw = P.yaw + turn; Object.assign(k, { state: 'chase', dead: !!anim.fall });
    Object.assign(k.anim, { yOff: 0, fall: 0, climb: false, attack: -1, speed: k.speed, phase: 1.1, ...anim });
  };
  const wait = () => new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(d))));
  window.shoot = async (w, h, [cx, cy, cz], [tx, ty, tz], fov = 30) => {
    await wait();
    const [x, z] = at(cx, cz), [lx, lz] = at(tx, tz), size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio(), was = renderer.toneMappingExposure;
    cam.position.set(x, cy, z); cam.aspect = w / h; cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(lx, ty, lz);
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); renderer.toneMappingExposure = was * exposure;
    const gun = A.S.three.camera.visible; A.S.three.camera.visible = false;
    renderer.setRenderTarget(null); renderer.render(scene, cam);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(renderer.domElement, 0, 0, w, h);
    A.S.three.camera.visible = gun; renderer.toneMappingExposure = was; renderer.setPixelRatio(ratio); renderer.setSize(size.x, size.y, false);
    return c;
  };
  window.sheet = (tiles, cols) => {
    const w = tiles[0].width, h = tiles[0].height, c = document.createElement('canvas');
    c.width = w * cols; c.height = h * Math.ceil(tiles.length / cols);
    const g = c.getContext('2d'); tiles.forEach((t, i) => g.drawImage(t, (i % cols) * w, Math.floor(i / cols) * h));
    return c.toDataURL('image/jpeg', 0.88);
  };
  // (frozen, the horde doesn't step its motion: the sheets do. All of its state is on the zombie, so a second copy of the module serves)
  window.Motion = await import('/src/zombies/motion.js'); window.Shape = await import('/src/zombies/shape.js');
}, threeUrl, +(process.env.EXPOSURE || 1.7));

/** The numbers behind the sheets: soles, planted feet and the fallen, for every gait, kind and fall. */
const numbers = await page.evaluate(() => {
  const { Motion, Shape, airblops: A } = window, rigs = [0, 1, 2, 3].map(Shape.buildRig), out = { under: [], slip: [], high: [], tall: [] };
  const sole = (o, y, z) => { const e = o.matrixWorld.elements; return [e[4] * y + e[8] * z + e[12], e[5] * y + e[9] * z + e[13], e[6] * y + e[10] * z + e[14]]; };
  for (const [tier, gaits] of [5, 2, 3, 1].entries()) for (let gait = 0; gait < gaits; gait++) for (const share of [0.35, 1]) {
    const [id] = window.cast([{ tier, gait }]), z = A.Horde.byId(id), rig = rigs[tier], v = z.speed * share;
    window.put(id, 0, 4, 0, { speed: v });
    let low = 9, slip = 0, planted = 0, was = null;
    for (let i = 0; i < 400; i++) {
      Motion.cadence(z, 0.01); Motion.pose(z, rig);
      const now = ['ftL', 'ftR'].map((k) => { const heel = sole(rig[k], -Shape.ANKLE, 0.05), ball = sole(rig[k], -Shape.ANKLE, -0.1); low = Math.min(low, heel[1], ball[1]); return ball; });
      // over the ground a planted ball goes back as fast as the body goes on
      if (was) now.forEach((b, k) => { if (b[1] < 0.012 && was[k][1] < 0.012) { planted++; slip += Math.abs((b[2] - was[k][2]) * z.look.scale - v * 0.01); } });
      was = now;
    }
    out.under.push([`${tier}/${gait}`, +low.toFixed(3)]); out.slip.push([`${tier}/${gait} at ${v.toFixed(1)} m/s`, +(slip / Math.max(1, planted) / 0.01 / Math.max(1.5, v)).toFixed(2)]);
  }
  for (const tier of [0, 1, 2]) for (const kind of ['back', 'blown', 'knees', 'front', 'dive', 'spin', 'crumple']) {
    const [id] = window.cast([{ tier }]), z = A.Horde.byId(id), rig = rigs[tier];
    window.put(id, 0, 4); Motion.pose(z, rig); z.anim.m.only = kind; z.dead = true;
    let low = 9, high = 0;
    for (let i = 0; i < 160; i++) { Motion.step(z, 0.0125); Motion.pose(z, rig); low = Math.min(low, ...rig.bones.map((o) => o.matrixWorld.elements[13])); }
    for (const o of rig.bones) high = Math.max(high, o.matrixWorld.elements[13]);
    out.high.push([`${tier}/${kind}`, +high.toFixed(2)]); out.tall.push([`${tier}/${kind}`, +low.toFixed(3)]);
  }
  A.Horde.reset();
  return out;
});
const over = (list, far) => list.filter(([, v]) => far(v)).map((x) => x.join(' ')).join(', ');
const rule = (text, list, far) => check(!over(list, far), `${text}${over(list, far) ? `: ${over(list, far)}` : ''}`);
rule('no sole goes more than 2.5 cm under the ground', numbers.under, (v) => v < -0.025);
// (the limp, 0/1, drags a foot on purpose)
rule('planted feet stay put (they slip under a sixth of the pace, or 25 cm/s)', numbers.slip.filter(([k]) => !k.startsWith('0/1')), (v) => v > 0.17);
rule('the fallen lie flat (no joint over 65 cm: a shoulder, on their side)', numbers.high, (v) => v > 0.65);
rule('no joint of the fallen goes under the ground', numbers.tall, (v) => v < 0);

const shots = {
  kinds: async () => {
    const ids = window.cast([{ tier: 0, look: { vest: 1 } }, { tier: 0, look: { vest: 0 } }, { tier: 1 }, { tier: 2 }, { tier: 3 }]), out = [];
    for (const turn of [Math.PI, Math.PI / 2, 0]) { ids.forEach((id, i) => window.put(id, (i - 2) * 1.05, 4, turn, { speed: 1.2, phase: 0.9 + i })); out.push(await window.shoot(1300, 560, [0, 1.25, -1.2], [0, 1.03, 4], 27)); }
    return window.sheet(out, 1);
  },
  faces: async () => {
    const ids = window.cast([{ tier: 0, look: { vest: 1, parts: 4 } }, { tier: 0, look: { parts: 1 } }, { tier: 1, look: { parts: 2 } }, { tier: 2, look: { parts: 0 } }, { tier: 3 }]), out = [];
    for (const [i, id] of ids.entries()) {
      ids.forEach((o, j) => window.put(o, (j - 2) * 3, 3, Math.PI, { speed: 0.1, phase: 0.6 }));
      await window.shoot(8, 8, [0, 1, 0], [0, 1, 1]);
      const h = window.airblops.Horde.byId(id).hb.head.y;
      for (const [dx, dz] of [[0.1, -0.85], [0.75, -0.45]]) { const x = (i - 2) * 3; out.push(await window.shoot(420, 420, [x + dx, h + 0.03, 2.85 + dz], [x, h - 0.03, 2.85], 26)); }
    }
    return window.sheet(out, 4);
  },
  walks: async () => {
    const rows = [...[0, 1, 2, 3, 4].map((gait) => ({ tier: 0, gait })), ...[0, 1].map((gait) => ({ tier: 1, gait })), ...[0, 1, 2].map((gait) => ({ tier: 2, gait })), { tier: 3, gait: 0 }], out = [];
    for (const row of rows) { const [id] = window.cast([row]); for (let i = 0; i < 6; i++) { window.put(id, 0, 4, 2, { phase: i * Math.PI / 3 }); out.push(await window.shoot(210, 240, [0, 1.15, -1], [0, 0.92, 4], 26)); } }
    return window.sheet(out, 6);
  },
  swings: async () => {
    const [id] = window.cast([{ tier: 0, gait: 0, look: { missing: 0 } }]), z = window.airblops.Horde.byId(id), out = [];
    for (let kind = 0; kind < 4; kind++) for (const t of [0.12, 0.3, 0.38, 0.45, 0.62, 0.85]) {
      window.put(id, 0, 4, 2.4, { speed: 0, attack: t }); await window.shoot(8, 8, [0, 1, 0], [0, 1, 1]); z.anim.m.swing = kind; z.anim.m.was = t; out.push(await window.shoot(210, 240, [0, 1.3, -1], [0, 1.02, 4], 26));
    }
    return window.sheet(out, 6);
  },
  hits: async () => {
    const out = [];
    for (const [zone, power, side] of [['head', 0.15, 0], ['body', 0.15, 0], ['body', 0.15, 3], ['limb', 0.15, 0], ['body', 0.5, 0], ['body', 0.5, 4]]) {
      const [id] = window.cast([{ tier: 0, gait: 0, look: { missing: 0 } }]), z = window.airblops.Horde.byId(id);
      window.put(id, 0, 4, 2.4, {});
      const from = z.pos.clone().add({ x: -Math.sin(z.yaw) * 5 + Math.cos(z.yaw) * side * 3, y: 0, z: -Math.cos(z.yaw) * 5 - Math.sin(z.yaw) * side * 3 });
      z.maxHp = z.hp = 1000;
      window.airblops.Horde.react(z, power * 1000, { from, zone });
      for (const dt of [0.03, 0.05, 0.08, 0.12, 0.16, 0.24]) { window.Motion.step(z, dt); out.push(await window.shoot(210, 240, [0, 1.3, -1], [0, 1.0, 4], 26)); }
    }
    return window.sheet(out, 6);
  },
  falls: async () => {
    const A = window.airblops, out = [];
    for (const kind of ['back', 'blown', 'knees', 'front', 'dive', 'spin', 'crumple']) {
      const [id] = window.cast([{ tier: kind === 'dive' ? 2 : kind === 'front' ? 1 : 0, gait: 0 }]);
      const z = A.Horde.byId(id);
      for (const t of [0.12, 0.25, 0.4, 0.55, 0.75, 1.3]) {
        window.put(id, 0, 4, 2, { fall: 0 }); if (z.anim.m) z.anim.m.fall = null; await window.shoot(8, 8, [0, 1, 0], [0, 1, 1]);
        z.dead = true; z.deathT = 0; z.anim.fall = 0.0001; z.anim.m.only = kind;
        await window.shoot(8, 8, [0, 1, 0], [0, 1, 1]); z.anim.fall = t; z.deathT = 0;
        out.push(await window.shoot(230, 200, [0, 1.6, -1.4], [0, 0.6, 4], 27));
      }
    }
    return window.sheet(out, 6);
  },
  far: async () => {
    const out = [];
    for (const [tier, look] of [[0, { vest: 1 }], [1], [2], [3]]) {
      const [id] = window.cast([{ tier, look }]);
      for (const x of [0, 9.5]) { window.put(id, x, 4, 2.6, { speed: 1.2 }); out.push(await window.shoot(320, 420, [x, 1.2, -1], [x, 1, 4], 26)); }
    }
    return window.sheet(out, 8);
  }
};
for (const name of want) {
  const url = await page.evaluate(shots[name]);
  fs.writeFileSync(`${dir}/${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`${dir}/${name}.jpg`);
}
if (errors.length) { bad++; console.log('page errors:', errors.slice(0, 6)); }
await browser.close();
process.exit(bad ? 1 : 0);
