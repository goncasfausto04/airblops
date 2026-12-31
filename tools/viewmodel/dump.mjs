/**
 * Dump each weapon's viewmodel triangles (in the weapon root's coordinates: opaque, visible, not the
 * hands) and its hands spec, for fitting glove poses offline (see fit/).
 *
 *   node viewmodel/dump.mjs [ids|all] [outdir]     writes <outdir>/<id>.json { hands, meshes: [{ name, tris }] }
 */
import fs from 'fs';
import { openGame, equip, weaponIds, outDir } from '../lib/game.mjs';

const out = outDir('geo', process.argv[3]);
fs.mkdirSync(out, { recursive: true });
const { browser, page, threeUrl } = await openGame({ width: 800, height: 450 });
const ids = !process.argv[2] || process.argv[2] === 'all' ? await weaponIds(page) : process.argv[2].split(',');
for (const id of ids) {
  await equip(page, id, 800);
  const data = await page.evaluate(async (threeUrl, shell) => {
    const THREE = await import(threeUrl);
    const vm = window.airblops.S.three.vmScene;
    let model = null;
    vm.traverse((o) => { if (o.userData && o.userData.parts && !model) model = o; });
    const parts = model.userData.parts, info = model.userData.info;
    // SHELL=1 includes the round at its loading-port contact for m870Load.
    if (shell && parts.handShell) {
      parts.handShell.visible = true;
      parts.handShell.position.set(0, -0.041, -0.083);
    }
    if (shell && parts.clip) parts.clip.visible = true;   // (the Kar98k's clip, for kar98kLoad: writes clip.json)
    model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
    const handObjs = ['rightHand', 'leftHand', 'rightArm', 'leftArm'].map((k) => parts[k]).filter(Boolean);
    const inHands = (o) => { for (let p = o; p; p = p.parent) if (handObjs.includes(p)) return true; return false; };
    const visible = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const meshes = [];
    model.traverse((o) => {
      if (!o.isMesh || !visible(o) || inHands(o) || o.material.transparent) return;
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const g = o.geometry, pos = g.attributes.position, idx = g.index, v = new THREE.Vector3(), tris = [];
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m); tris.push(+v.x.toFixed(5), +v.y.toFixed(5), +v.z.toFixed(5)); }
      const names = []; for (let p = o; p && p !== model; p = p.parent) if (p.name) names.push(p.name);
      meshes.push({ name: names.join('<') || o.name || '', tris });
    });
    return { hands: info.hands, meshes };
  }, threeUrl, process.env.SHELL === '1');
  fs.writeFileSync(`${out}/${process.env.SHELL === '1' ? { m870: 'shell', kar98k: 'clip' }[id] || id : id}.json`, JSON.stringify(data));
  console.log(id, data.meshes.length, 'meshes', data.meshes.reduce((s, m) => s + m.tris.length / 9, 0), 'triangles');
}
await browser.close();
