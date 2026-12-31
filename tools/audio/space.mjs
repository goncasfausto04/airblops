/**
 * node audio/space.mjs [outdir] — play the airport offline in Firefox. Check the
 * A350, directional filtering, the source budget, both settings panels, the
 * heartbeat and pending speech. Save the two panels and report any page errors.
 */
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('space', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const { browser, page, errors } = await openGame({ start: false, width: 1280, height: 720 });
try {
  await page.click('#btn-settings');
  const panel = async (id) => {
    const card = await page.waitForSelector('#' + id + ' .panel', { visible: true });
    await card.screenshot({ path: dir + '/' + id + '.png' });
    const [width, height] = await card.evaluate((p) => [p.scrollWidth - p.clientWidth, p.scrollHeight - p.clientHeight]);
    assert.ok(width <= 1 && height <= 1, id + ' panel overflow ' + [width, height]);
  };
  await panel('settings');
  const speech = await page.evaluate(async () => {
    const { Announcer, Config } = window.airblops;
    const input = (id, value) => {
      const field = document.getElementById('set-' + id);
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    const calls = [];
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
      getVoices: () => [], cancel: () => {}, speak: (u) => calls.push([u.text, u.volume])
    } });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: class { constructor(text) { this.text = text; } } });
    input('ambience', 0);
    Announcer.say('leaving', { delay: 30 }); Announcer.stop();
    Announcer.say('muted', { delay: 30 }); input('announcer', 0);
    input('announcer', 0.5);
    Announcer.say('master', { delay: 30 }); input('vol', 0);
    input('vol', 0.8);
    Announcer.say('round');
    await new Promise((resolve) => setTimeout(resolve, 90));
    const saved = JSON.parse(localStorage.getItem('airblops_settings_v3'));
    return [calls, saved.ambience, saved.announcer, Config.settings.volume];
  });
  assert.equal(speech[0].length, 1);
  assert.equal(speech[0][0][0], 'round');
  assert.ok(Math.abs(speech[0][0][1] - 0.44) < 0.001);
  assert.deepEqual(speech.slice(1), [0, 0.5, 0.8]);
  await page.click('#btn-settings-close');
  await page.evaluate(() => {
    const { Config, Match } = window.airblops;
    Object.assign(Config.profile, { mode: 'ZM', map: 'aeroporto', players: 1 });
    Match.start();
  });
  await sleep(1200);
  await page.keyboard.press('Escape');
  await sleep(250);
  await panel('pause');
  const settings = await page.evaluate(() => ['ambience', 'announcer'].map((id) => document.querySelector('#pause #out-' + id).textContent));
  assert.deepEqual(settings, ['0%', '50%']);

  const r = await page.evaluate(async () => {
    const { Sfx, World, Zombies, S } = window.airblops;
    const { ctx, outside, out } = Sfx.bus();
    const camera = S.three.camera.position.clone(), cabin = camera.clone().set(0, 5.75, -1.1);
    const apron = camera.clone().set(26, 1.64, 15);
    const hit = World.raycast(cabin, camera.clone().set(0, -1, 0), 6);
    const saved = hit.point.clone();
    const result = { map: Sfx.mapId(), apron: World.shotSpace(apron).indoor, cabin: World.shotSpace(cabin).indoor,
      wall: World.shotSpace(cabin.clone().setZ(-8), cabin).muffled,
      aisle: World.shotSpace(cabin.clone().setX(3), cabin).muffled };
    // Trace the real game's output graph in this one synchronous frame.
    const real = { gain: ctx.createGain, filter: ctx.createBiquadFilter, buffer: ctx.createBufferSource, osc: ctx.createOscillator };
    let sources = 0, heart = 0;
    const filters = [];
    ctx.createBiquadFilter = () => { const f = real.filter.call(ctx); filters.push(f); return f; };
    ctx.createBufferSource = () => { sources++; return real.buffer.call(ctx); };
    ctx.createOscillator = () => { sources++; return real.osc.call(ctx); };
    ctx.createGain = () => {
      const g = real.gain.call(ctx), connect = g.connect.bind(g);
      g.connect = (dest) => { if (dest === out) heart++; return connect(dest); };
      return g;
    };
    Sfx.setListener(cabin, 0);
    function step(point) {
      filters.length = 0;
      Sfx.play('footstep', { pos: point });
      return filters[0].frequency.value;
    }
    const ahead = cabin.clone().setZ(-2.2);
    result.front = step(ahead);
    Sfx.setListener(cabin, Math.PI);
    result.rear = step(ahead);
    result.blocked = step(cabin.clone().setZ(-8));
    result.hitPreserved = hit.point.equals(saved);
    result.bedGain = outside.gain.value;
    heart = 0;
    S.player.hp = 5;
    Zombies.update(0.05);
    result.heartbeat = heart;
    Sfx.setListener(apron, 0);
    const pos = apron.clone().setZ(12);
    const count = (name, point = pos) => {
      const was = sources;
      Sfx.play(name, { pos: point });
      return sources - was;
    };
    const pass = (end, offset) => {
      const was = sources;
      const at = (x) => apron.clone().set(apron.x + x, apron.y, apron.z + offset);
      Sfx.passBy(at(-5), at(end), apron);
      return sources - was;
    };
    result.stopped = pass(-1, 1) + pass(0, 0) + pass(5, 3);
    result.passed = pass(5, 1);
    result.pane = count('glass');
    result.pop = count('car_pop');
    for (let i = 0; i < 80; i++) count('crate_tick');
    result.detail = count('crate_tick') + count('glass') + count('impact') + count('z_die', apron.clone().setZ(3));
    result.warn = ['z_swipe', 'nade_bounce', 'hurt', 'footstep'].map((name) => count(name));
    ctx.createGain = real.gain; ctx.createBiquadFilter = real.filter;
    ctx.createBufferSource = real.buffer; ctx.createOscillator = real.osc;
    return result;
  });
  console.log(r);
  assert.equal(r.map, 'aeroporto');
  assert.ok(!r.apron && r.cabin && r.wall && !r.aisle && r.hitPreserved);
  assert.ok(r.front > r.rear * 3 && r.rear > r.blocked);
  assert.ok(r.bedGain < 0.001 && r.heartbeat >= 2);
  assert.ok(r.stopped === 0 && r.passed > 0 && r.pane === 1 && r.pop > 0);
  assert.ok(r.detail === 0 && r.warn.every((n) => n > 0));
  // Free-for-all has an extra row of pause buttons.
  await page.evaluate(() => {
    const { Match, Config } = window.airblops;
    Match.leave();
    Config.profile.mode = 'FFA';
    Match.start();
  });
  await sleep(1100);
  await page.keyboard.press('Escape');
  await sleep(250);
  await panel('pause');
  assert.deepEqual(errors, []);
  console.log('Settings, speech, real room probes, priority and heartbeat OK');
} finally {
  if (errors.length) console.error(errors.slice(0, 4));
  await browser.close();
}
