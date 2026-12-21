/**
 * node world/light.mjs [outdir] — check that fixed office windows admit sun
 * but stop shots, and that the hands and gun ease from shade to full sun.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('light', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const { browser, page, errors } = await openGame({ map: 'escritorio', quality: 'LOW' });
try {
  const glass = await page.evaluate(() => {
    const { S, World, Config } = window.airblops, p = S.player;
    p.god = p.noclip = true;
    document.getElementById('hud').hidden = true;
    p.pos.set(-8, 0, 10); p.smoothY = 0; p.vel.set(0, 0, 0);
    p.yaw = Math.PI; p.pitch = 0;
    const eye = p.pos.clone().setY(Config.PHYS.eyeStand);
    const windowEye = eye.clone().setZ(17.3);
    const hit = World.raycast(windowEye, World.SUN_DIR);
    return [World.sunVisible(eye), World.sunVisible(windowEye), hit?.surface];
  });
  assert.deepEqual(glass, [false, true, 'glass']);
  await sleep(1400);
  await page.screenshot({ path: `${dir}/shade.png` });
  const samples = await page.evaluate(async () => {
    const { S } = window.airblops;
    const key = S.three.vmScene.children.find((light) => light.isDirectionalLight);
    const values = [key.intensity];
    S.player.pos.z = 17.3;
    for (let i = 0; i < 80; i++) {
      await new Promise(requestAnimationFrame);
      values.push(key.intensity);
    }
    return values;
  });
  await page.screenshot({ path: `${dir}/sun.png` });
  const start = samples[0], end = samples.at(-1), steps = samples.filter((x) => x > start + 0.1 && x < end - 0.1);
  console.log({ start, end, intermediateFrames: steps.length, dir });
  assert.ok(end > start + 0.5 && steps.length >= 3, 'expected a gradual rise in key light');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
