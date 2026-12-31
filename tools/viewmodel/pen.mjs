/**
 * How far the gloves go into each gun at rest: glove vertices inside the gun's meshes (a vertex is
 * inside when at least 3 of 5 rays leave through a back face), with the worst depth and where.
 *
 *   node viewmodel/pen.mjs [ids|all] [step]     step: test every nth vertex (4)
 *
 * HOLD=bolt:0.3 (or pump:0.5) freezes that action at that point of it, for the hand on the bolt or the pump.
 * HOLD=reload:0.5 (reload!:0.5 for an empty one) does it to a reload, for a hand that passes an optic.
 *
 * After a fit expect 1-2 mm on a few vertices (the glove's mesh grid is 2.4 mm).
 */
import { openGame, equip, sleep, weaponIds } from '../lib/game.mjs';

const step = +(process.argv[3] || 4);
const { browser, page, errors, threeUrl } = await openGame({ width: 800, height: 450 });
const ids = !process.argv[2] || process.argv[2] === 'all' ? await weaponIds(page) : process.argv[2].split(',');
for (const id of ids) {
  await equip(page, id, 800);
  if (process.env.HOLD) {
    await page.evaluate(([kind, t]) => { const P = window.airblops.S.player;
      if (kind.startsWith('reload')) { P.reloading = true; P.reloadEmpty = kind === 'reload!'; P.reloadFlags = {}; P.reloadDuration = 2500; P.reloadTimer = 2500 * (1 - t); return; }
      P.action = kind; P.actionDur = 1000; P.actionT = 1000 * t; P.actionFlags = {}; }, process.env.HOLD.split(':'));
    await sleep(500);
  }
  const res = await page.evaluate(async (threeUrl, step) => {
    const THREE = await import(threeUrl);
    const vm = window.airblops.S.three.vmScene;
    let model = null;
    vm.traverse((o) => { if (o.userData && o.userData.parts && !model) model = o; });
    const parts = model.userData.parts;
    model.updateMatrixWorld(true);
    const handObjs = ['rightHand', 'leftHand', 'rightArm', 'leftArm'].map((k) => parts[k]).filter(Boolean);
    const inHands = (o) => { for (let p = o; p; p = p.parent) if (handObjs.includes(p)) return true; return false; };
    const visible = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const gun = [];
    model.traverse((o) => {
      if (!o.isMesh || !visible(o) || inHands(o) || o.material.transparent) return;
      const m = new THREE.Mesh(o.geometry, mat); m.matrixWorld.copy(o.matrixWorld); m.matrixAutoUpdate = false; gun.push(m);
    });
    const box = new THREE.Box3();
    gun.forEach((g) => { g.geometry.computeBoundingBox(); box.union(g.geometry.boundingBox.clone().applyMatrix4(g.matrixWorld)); });
    box.expandByScalar(0.002);
    const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
    const rc = new THREE.Raycaster(); rc.far = 0.3;
    const dirs = [[1, 0.13, 0.07], [-0.2, 1, 0.11], [0.09, -0.15, -1], [-1, -0.1, 0.2], [0.1, -1, -0.1]].map((d) => new THREE.Vector3(...d).normalize());
    const out = {};
    for (const key of ['rightHand', 'leftHand']) {
      const h = parts[key]; if (!h) continue;
      const mesh = h.children.find((c) => c.isMesh);
      const pos = mesh.geometry.attributes.position, p = new THREE.Vector3(), nrm = new THREE.Vector3();
      const hits = []; let tested = 0;
      for (let i = 0; i < pos.count; i += step) {
        p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        if (!box.containsPoint(p)) continue;
        tested++;
        let votes = 0, depth = 1;
        for (const d of dirs) {
          rc.set(p, d);
          const r = rc.intersectObjects(gun, false)[0];
          if (!r) continue;
          nrm.copy(r.face.normal).transformDirection(r.object.matrixWorld);
          if (nrm.dot(d) > 0) { votes++; depth = Math.min(depth, r.distance); }
        }
        if (votes >= 3) hits.push([...p.clone().applyMatrix4(inv).toArray().map((x) => +x.toFixed(3)), +depth.toFixed(4)]);
      }
      const cells = new Map();
      hits.forEach((h) => { const k = h.slice(0, 3).map((x) => Math.round(x * 100)).join(','); const c = cells.get(k) || { n: 0, d: 0 }; c.n++; c.d = Math.max(c.d, h[3]); cells.set(k, c); });
      out[key] = {
        tested, inside: hits.length, maxDepth: hits.reduce((m, h) => Math.max(m, h[3]), 0),
        cells: [...cells.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 6).map(([k, c]) => `${k}cm(${c.n}, ${(c.d * 1000).toFixed(1)}mm)`).join(' ')
      };
    }
    return out;
  }, threeUrl, step);
  console.log(id);
  for (const [k, v] of Object.entries(res)) console.log('  ', k, `inside ${v.inside}/${v.tested}, worst ${(v.maxDepth * 1000).toFixed(1)} mm`, v.cells);
}
if (errors.length) console.log('errors', errors.slice(0, 5));
await browser.close();
