/**
 * What each gun costs to draw: meshes (draw calls) and triangles of the first-person model without its
 * hands, and the triangles of the soldiers' version. Compare before and after a change to a model.
 *
 *   node viewmodel/calls.mjs [ids|all]
 */
import { openGame, equip } from '../lib/game.mjs';

const ALL = ['m4a1', 'aug', 'g3', 'scar', 'mp5k', 'ump45', 'bizon', 'm249', 'negev', 'awp', 'kar98k', 'm870', 'spas12', 'deagle', 'usp', 'glock', 'fiveseven'];
const ids = !process.argv[2] || process.argv[2] === 'all' ? ALL : process.argv[2].split(',');
const { browser, page, errors } = await openGame();
for (const id of ids) {
  await equip(page, id);
  const r = await page.evaluate(async (id) => {
    const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
    let model = null;
    window.airblops.S.three.vmScene.traverse((o) => { if (o.userData && o.userData.parts && !model) model = o; });
    const P = model.userData.parts, skip = new Set([P.rightHand, P.leftHand, P.rightArm, P.leftArm, P.flash].filter(Boolean));
    const out = { meshes: 0, triangles: 0, byPart: {} };
    const walk = (o, home) => {
      if (skip.has(o) || !o.visible) return;
      const part = Object.keys(P).find((k) => P[k] === o); if (part) home = part;
      if (o.isMesh) { out.meshes++; out.triangles += tris(o.geometry); out.byPart[home] = (out.byPart[home] || 0) + 1; }
      o.children.forEach((c) => walk(c, home));
    };
    walk(model, 'fixed');
    const { Weapons } = await import('/src/weapons/index.js');
    out.soldier = 0; Weapons.build(id, false).traverse((o) => { if (o.isMesh) out.soldier += tris(o.geometry); });
    return out;
  }, id);
  console.log(id.padEnd(7), JSON.stringify(r));
}
if (errors.length) console.log({ errors: errors.slice(0, 5) });
await browser.close();
process.exit(errors.length ? 1 : 0);
