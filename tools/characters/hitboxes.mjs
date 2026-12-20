/**
 * Where a soldier's hit areas are, in several stances, against another version of the game: a change of
 * looks must not change what a shot hits.
 *
 *   OLD_URL=http://127.0.0.1:5191 node characters/hitboxes.mjs [gun]
 *
 * FOREGRIP=1 compares the standard hold to the foregrip on the same server (M4A1 or M249).
 * OLD_URL serves the version to compare with (a checkout of the last release); AIRBLOPS_URL the new one.
 * Prints the biggest move of each box's centre (cm). The head and body may move 3 cm standing or
 * crouched, 6 cm moving; the limbs follow the animation, so theirs are only printed.
 */
import puppeteer from 'puppeteer-core';
import { GAME_URL } from '../lib/game.mjs';

const gun = process.argv[2] || 'm4a1';
async function measure(url, look = null) {
  const browser = await puppeteer.launch({ browser: 'firefox', executablePath: process.env.FIREFOX || '/usr/bin/firefox', headless: true });
  const page = await browser.newPage();
  await page.goto(`${url}/?debug&server=`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.airblops && window.airblops.World, { timeout: 30000 });
  const out = await page.evaluate(async ({ gun, look }) => {
    const { Characters } = await import('/src/characters/characters.js');
    const stances = { stand: {}, crouch: { crouch: 1 }, up: { pitch: 0.6 }, down: { pitch: -0.6 }, lean: { lean: 1 }, walk: { speed: 2.4 }, run: { speed: 5.6 }, crouchWalk: { speed: 2, crouch: 1 } }, res = {};
    for (const [name, pose] of Object.entries(stances)) {
      const g = Characters.create('A', gun, 0, look), n = 120, sum = {};
      g.userData.rig.phase = 0;
      for (let k = 0; k < n + 60; k++) {
        Characters.animate(g.userData.rig, 0.016, pose);
        if (k < 60) continue;
        g.updateMatrixWorld(true);
        g.userData.hitMeshes.forEach((m) => {
          const e = m.matrixWorld.elements, p = m.geometry.parameters, key = `${m.userData.hitZone} ${p.width}x${p.height}x${p.depth}${e[12] > 0.02 ? ' R' : e[12] < -0.02 && m.userData.hitZone === 'limb' ? ' L' : ''}`;
          (sum[key] = sum[key] || [0, 0, 0, 0]).forEach((v, i, a) => { a[i] = v + (i < 3 ? e[12 + i] : 1); });
        });
      }
      res[name] = Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v.slice(0, 3).map((x) => x / v[3])]));
      Characters.dispose(g);
    }
    return res;
  }, { gun, look });
  await browser.close();
  return out;
}
const grip = process.env.FOREGRIP === '1';
const old = await measure(grip ? GAME_URL : process.env.OLD_URL), now = await measure(GAME_URL, grip ? { grip: 'foregrip' } : null);
let bad = 0;
for (const s of Object.keys(now)) {
  const row = [];
  for (const k of Object.keys(now[s])) {
    const a = old[s][k], b = now[s][k], key = k.replace(/ R| L/, '');
    if (!a) { if (/head|body/.test(key)) bad++; row.push(`${k}: no match`); continue; }
    const cm = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100;
    if (/head|body/.test(k) && cm > (/walk|run/i.test(s) ? 6 : 3)) { bad++; row.push(`** ${k}: ${cm.toFixed(1)} (${b.map((v, i) => ((v - a[i]) * 100).toFixed(1))})`); } else row.push(`${k}: ${cm.toFixed(1)}`);
  }
  console.log(s.padEnd(11), row.join(' | '));
}
console.log(bad ? `${bad} head/body boxes moved too far` : 'head and body hit areas are where they were');
process.exit(bad ? 1 : 0);
