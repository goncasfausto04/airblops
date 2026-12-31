/** Run partial and empty reloads at fixed steps in the live player. Check moving
 * contacts, action timing, ammo and both hands returning to their fitted holds.
 * AIRBLOPS_URL=http://localhost:5181 node viewmodel/reloads.mjs [ids] */
import { applyAttachments, FITS } from '../../shared/attachments.js';
import { openGame, weaponIds } from '../lib/game.mjs';

const { browser, page, errors } = await openGame();
try {
  let total = 0;
  for (const id of process.argv[2]?.split(',') || await weaponIds(page)) {
    const def = await page.evaluate(id => window.airblops.Config.WEAPONS[id], id);
    const results = await page.evaluate((id, fits, extended) => {
      const { S, Player, Config } = window.airblops, p = S.player;
      const gun = Config.WEAPONS[id];
      if (gun.thrown || gun.isMelee) return [];
      p.god = true;
      const runs = [];
      for (const grip of fits?.grip ? [null, 'foregrip'] : [null]) {
        for (const empty of [false, true]) {
          for (const magType of fits?.mag ? [null, 'extmag'] : [null]) {
            const label = [id, grip || 'stock', magType || 'standard', empty ? 'empty' : 'partial'].join('/');
            const check = (v, msg) => { if (!v) throw new Error(label + ' ' + msg); };
            const wep = magType ? extended : gun;
            p.slots[1] = { id, wep, mag: empty ? 0 : wep.magSize - 1, look: { grip, mag: magType } };
            p.activeSlot = 2;
            Player.switchSlot(1);
            p.drawTimer = 0;
            let parts;
            S.three.vmScene.traverse(o => { if (o.userData.parts) parts = o.userData.parts; });
            const { leftHand, rightHand, mag, pump, charge, bolt, slide, reload } = parts;
            if (fits?.grip) check(parts.leftBase.vertical === !!grip, 'wrong starting grip');
            const relative = (part, hand) => {
              part.updateMatrix(); hand.updateMatrix();
              return part.matrix.clone().invert().multiply(hand.matrix);
            };
            const contacts = {};
            function track(name, part, hand) {
              const m = relative(part, hand);
              contacts[name] ||= m;
              check(m.elements.every((v, i) => Math.abs(v - contacts[name].elements[i]) < 1e-6), name + ' slipped');
            }
            Player.startReload();
            check(p.reloading && p.reloadEmpty === empty, 'did not start');
            let steps = 0;
            while ((p.reloading || p.action) && ++steps < 600) {
              Player.update(1 / 60);
              const t = 1 - p.reloadTimer / p.reloadDuration;
              if (mag && t > 0.2 && t < 0.58) track('mag', mag, leftHand);
              if (parts.cover && ((t > 0.08 && t < 0.13) || (t > 0.66 && t < 0.71))) {
                const latch = leftHand.position.clone().set(-0.027, 0.051, 0.09);
                const palm = leftHand.position.clone().sub(reload.cover.pos).add(latch);
                latch.applyQuaternion(parts.cover.quaternion).add(parts.cover.position);
                check(palm.distanceTo(latch) < 1e-6, 'feed cover slipped');
                if (parts.cover.rotation.x < -0.5) contacts.cover = true;
              }
              if (pump && p.action === 'pump') track('pump', pump, leftHand);
              if (parts.clip?.visible && t < 0.52) track('clip', parts.clip, leftHand);
              if (parts.handShell?.visible) track('shell', parts.handShell, leftHand);
              if (charge && charge.position.z > charge.userData.base.pos.z + 0.001) {
                track('charge', charge, reload.right ? rightHand : leftHand);
              }
              if (bolt && bolt.position.z > bolt.userData.base.pos.z + 0.001) track('bolt', bolt, rightHand);
              if (slide && gun.shellReload && p.reloading) check(p.slideLocked === empty, 'bolt held open');   // until the last shell is in
              if (slide && !gun.shellReload && t > 0.4 && t < 0.6) check((slide.position.z > slide.userData.base.pos.z + 0.02) === empty, 'slide lock');
              if (slide && !gun.shellReload && t > 0.8) check(slide.position.distanceTo(slide.userData.base.pos) < 1e-6, 'slide release');
            }
            check(steps < 600 && Player.currentSlot().mag === wep.magSize, 'did not finish');
            check(mag ? contacts.mag : contacts.clip || contacts.shell, 'missing exchange');
            if (parts.cover) check(contacts.cover && parts.cover.rotation.x === 0, 'feed cover cycle');
            if (slide) check(!p.slideLocked, 'slide left open');
            if (pump) check(!!contacts.pump === empty, 'pump cycle');
            if (bolt) check(!!contacts.bolt === (empty || !!gun.clipReload), 'bolt cycle');
            if (charge && id !== 'm4a1') check(!!contacts.charge === empty, 'charge cycle');
            for (const side of ['left', 'right']) {
              const hand = parts[side + 'Hand'], base = parts[side + 'Base'];
              check(hand.position.distanceTo(base.pos) < 1e-6 && hand.quaternion.angleTo(base.quat) < 1e-6
                && hand.children[0].geometry === base.geometry, side + ' failed to return');
            }
            runs.push(label);
          }
        }
      }
      return runs;
    }, id, FITS[id], FITS[id]?.mag ? applyAttachments(def, { mag: 'extmag' }) : null);
    total += results.length;
    if (results.length) console.log(results.join(' '));
  }
  console.log(total, 'reloads passed');
} finally {
  await browser.close();
  if (errors.length) { console.error(errors); process.exitCode = 1; }
}
