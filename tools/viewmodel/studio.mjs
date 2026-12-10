/**
 * Close-ups of a viewmodel from any angle (the viewmodel camera is moved; the HUD is hidden).
 *
 *   node viewmodel/studio.mjs spec.json [outdir]
 *
 * spec.json: [{ id, name, target, from | eye, fov?, hide?, offset? }]
 *   id      weapon id; name the PNG's name
 *   target  'rightHand' | 'leftHand' | 'gun' | [x, y, z] in the weapon root's coordinates
 *   from    camera offset from the target [dx, dy, dz] (viewmodel space: -Z ahead, +X right)
 *   fov     degrees (30); hide: true hides the hands and arms; offset: added to the target
 *   eye     instead of from: the camera goes this fraction of the way from the player's eye to the target
 *           (0.6: the player's own view of it, closer)
 *   local   true: `from` is in the weapon root's own axes (a side view stays a side view however the
 *           viewmodel turns the weapon, e.g. the knife)
 */
import fs from 'fs';
import { openGame, equip, sleep, outDir } from '../lib/game.mjs';

const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = outDir('studio', process.argv[3]);
fs.mkdirSync(out, { recursive: true });
const { browser, page, errors } = await openGame();
await page.evaluate(() => document.querySelectorAll('#hud, .hud, #minimap').forEach((e) => { e.style.visibility = 'hidden'; }));
let cur = null;
for (const s of spec) {
  if (s.id !== cur) { await equip(page, s.id); cur = s.id; }
  await page.evaluate((s) => {
    const A = window.airblops, cam = A.S.three.vmCamera, vm = A.S.three.vmScene;
    let model = null;
    vm.traverse((o) => { if (o.userData && o.userData.parts && !model) model = o; });
    const parts = model.userData.parts;
    model.updateMatrixWorld(true);
    const p = cam.position.clone().set(0, 0, 0);
    if (Array.isArray(s.target)) p.fromArray(s.target).applyMatrix4(model.matrixWorld);
    else if (s.target === 'gun') p.setFromMatrixPosition(model.matrixWorld);
    else parts[s.target].getWorldPosition(p);
    if (s.offset) p.add(cam.position.clone().fromArray(s.offset));
    ['rightHand', 'leftHand', 'rightArm', 'leftArm'].forEach((k) => { if (parts[k]) parts[k].visible = !s.hide; });
    // eye: k puts the camera on the line from the player's eye (the camera's rest point) to the target,
    // k of the way along, so the target is seen as the player sees it, only closer
    const from = s.eye != null ? p.clone().multiplyScalar(s.eye - 1) : cam.position.clone().fromArray(s.from);
    if (s.local && s.eye == null) from.transformDirection(model.matrixWorld).multiplyScalar(Math.hypot(...s.from));
    // the viewmodel resets the camera every frame: hold it
    const up = s.local ? cam.up.clone().set(0, 1, 0).transformDirection(model.matrixWorld) : cam.up.clone().set(0, 1, 0);
    // (the viewmodel sets its camera's fov every frame: hold this one until the shot is taken)
    const fov = s.fov || 30;
    Object.defineProperty(cam, 'fov', { configurable: true, get: () => fov, set: () => {} });
    const put = () => { cam.up.copy(up); cam.position.copy(p).add(from); cam.lookAt(p); cam.updateProjectionMatrix(); };
    put(); window.__hold = setInterval(put, 5);
  }, s);
  await sleep(500);
  await page.screenshot({ path: `${out}/${s.name}.png` });
  await page.evaluate(() => { clearInterval(window.__hold); const cam = window.airblops.S.three.vmCamera; delete cam.fov; cam.fov = 58; cam.up.set(0, 1, 0); cam.position.set(0, 0, 0); cam.rotation.set(0, 0, 0); });
}
console.log(`${spec.length} shots in ${out}`, errors.length ? { errors: errors.slice(0, 10) } : '');
await browser.close();
