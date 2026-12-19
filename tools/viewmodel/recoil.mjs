/**
 * Fire single M4A1 shots in a live match with fixed player time steps. The first-person
 * gun should move back, settle, and give the same kick at equal times across frame rates.
 * Run with node viewmodel/recoil.mjs against the local Vite server.
 */
import assert from 'node:assert/strict';
import { equip, openGame } from '../lib/game.mjs';

const { browser, page, errors } = await openGame();
try {
  await equip(page, 'm4a1');
  const shots = await page.evaluate(() => {
    const { S, Player } = window.airblops;
    const root = S.three.vmScene.children.find((o) => o.isGroup && o.children.some((m) => m.userData.parts));
    const trials = [];
    for (const ads of [false, true]) {
      Player.setAds(ads);
      for (const fps of [60, 120, 30, 25, 20]) {
        for (let i = 0; i < 180; i++) Player.update(1 / 60);
        const start = root.position.z, fired = S.player.shotsFired;
        Player.setFiring(true);
        Player.setFiring(false);
        const offsets = [];
        for (let i = 0; i < fps; i++) {
          Player.update(1 / fps);
          offsets.push(root.position.z - start);
        }
        trials.push({ ads, fps, shots: S.player.shotsFired - fired, first: offsets[0],
          peak: Math.max(...offsets), at200ms: offsets[fps / 5 - 1], end: offsets.at(-1) });
      }
    }
    return trials;
  });
  console.table(shots);
  for (const s of shots) {
    const ref = shots.find((t) => t.ads === s.ads && t.fps === 60);
    assert.equal(s.shots, 1);
    assert.ok(s.first > 0 && Math.abs(s.end) < 1e-8, 'kick direction or settling');
    assert.ok(Math.abs(s.peak / ref.peak - 1) < 0.06, 'peak varies too much between samples');
    assert.ok(Math.abs(s.at200ms - ref.at200ms) < 1e-9, 'different displacement at 200 ms');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
