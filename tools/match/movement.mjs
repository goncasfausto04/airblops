/**
 * node match/movement.mjs — exercise the real player at fixed frame rates in a
 * short test lane. Check distance, collision, stances, landings, movement sounds,
 * jumps that come down on a rail and grenade contacts.
 */
import assert from 'node:assert/strict';
import { openGame } from '../lib/game.mjs';

const { browser, page, errors } = await openGame({ quality: 'LOW' });
try {
  const results = await page.evaluate(() => {
    const { S, Player, World, Config, Effects, Sfx } = window.airblops;
    const P = S.player, cam = S.three.camera, checks = [];
    const check = (v, label) => { if (!v) throw new Error(label); checks.push(label); };
    const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
    const tick = (frames, fps = 60) => { for (let i = 0; i < frames; i++) Player.update(1 / fps); };
    const sounds = [], play = Sfx.play;
    Sfx.play = (name, opts = {}) => { sounds.push({ name, ...opts }); play(name, opts); };
    const metal = (name) => sounds.filter((s) => s.name === name && s.surface === 'metal');
    World.colliders.length = 0;
    World.addCollider(0, 1, -6, 8, 2, 0.2, 0, { surface: 'wood' });
    World.addCollider(0, -0.05, 0, 8, 0.1, 16, 0, { surface: 'metal' });
    const origin = P.pos.clone().set(0, 1, 0), dir = origin.clone().set(0, 0, -1);
    const hit = World.raycast(origin, dir);
    const space = World.shotSpace(origin, dir.clone().multiplyScalar(8).add(origin));
    check(space.muffled && !space.indoor && hit.surface === 'wood' && Math.abs(hit.dist - 5.9) < 0.001, 'wall muffles without changing hit');
    check(World.floorSurface(P.pos.clone().set(0, 0, 0)) === 'metal', 'metal floor');
    const corner = origin.clone().set(4.29, 0, -5.61);
    check(World.canRise(corner, Config.PHYS.playerRadius, Config.PHYS.standHeight), 'clear of wall corner');
    corner.x -= 0.1;
    check(!World.canRise(corner, Config.PHYS.playerRadius, Config.PHYS.standHeight), 'overlapping wall corner');
    for (const fps of [20, 60, 120]) {
      Player.spawnAt({ x: 0, z: 0, yaw: 0 });
      tick(4);
      sounds.length = 0;
      key('KeyW', true); tick(fps * 2, fps);
      const phase = P.bobPhase;
      check(Math.abs(P.pos.z + 5.52) < 0.001 && P.stepCount === 3 && Math.abs(phase * 1.62 / Math.PI + P.pos.z) < 0.01, 'distance at ' + fps);
      key('ShiftLeft', true); tick(fps, fps);
      check(P.bobPhase === phase && !P.sprinting && Math.abs(cam.position.y - Config.PHYS.eyeStand) < 0.001, 'blocked sprint at ' + fps);
      check(metal('footstep').length === 3, 'one sound per contact at ' + fps);
      key('ShiftLeft', false); key('KeyW', false);
    }
    Player.spawnAt({ x: 0, z: 2, yaw: 0 });
    key('KeyW', true); key('ShiftLeft', true); tick(28);
    check(P.sprinting && P.stepCount > 0, 'open sprint');
    check(metal('footstep').some((s) => s.sprint), 'sprint sounds');
    const toggleProne = () => { key('KeyZ', true); key('KeyZ', false); tick(2); };
    toggleProne();
    check(P.prone && !P.sprinting, 'can go prone mid-sprint');
    key('ShiftLeft', false); tick(2);
    key('ShiftLeft', true); tick(4);
    check(!P.prone && !P.crouching && P.sprinting, 'sprint rises from prone');
    sounds.length = 0;
    key('KeyC', true); tick(3);
    check(P.sliding && P.crouching, 'sprint into slide');
    const before = P.bobPhase;
    tick(6);
    check(P.sliding && P.bobPhase === before, 'slide without footsteps');
    check(metal('slide').length === 1 && !metal('footstep').length, 'one scrape on slide');
    key('KeyW', false); key('ShiftLeft', false); key('KeyC', false);
    Player.spawnAt({ x: 0, z: -5.52, yaw: 0 });
    key('KeyC', true); tick(40);
    check(P.crouching && Math.abs(cam.position.y - Config.PHYS.eyeCrouch) < 0.01, 'crouch');
    key('KeyC', false);
    const slot = P.activeSlot;
    key('KeyZ', true);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', repeat: true }));
    key('KeyZ', false); tick(50);
    check(P.activeSlot === slot && P.prone, 'tap stays prone and ignores key repeat');
    key('KeyB', true); key('KeyB', false); tick(1);
    check(P.activeSlot !== slot && P.prone, 'last weapon while prone');
    check(P.prone && Math.abs(cam.position.y - Config.PHYS.eyeProne) < 0.01, 'prone');
    key('Space', true); key('ShiftLeft', true); key('KeyS', true); tick(60);
    check(P.grounded && !P.sprinting && P.pos.z > -4.6 && P.pos.z < -4, 'crawl speed and jump lock');
    key('Space', false); key('ShiftLeft', false); key('KeyS', false);
    key('KeyC', true); tick(30);
    check(!P.prone && P.crouching && !P.sliding, 'crouch rises from prone without sliding');
    key('KeyC', false); tick(10);
    check(!P.crouching && !P.prone, 'releasing crouch stands');
    toggleProne();
    const roof = World.addCollider(0, 0.88, -4, 4, 0.2, 4);
    check(World.shotSpace(P.pos).indoor, 'overhead reflection');
    key('KeyW', true); key('ShiftLeft', true); tick(3);
    check(P.prone && !P.sprinting && !P.wantProne, 'sprint respects low cover');
    key('KeyW', false); key('ShiftLeft', false); tick(30);
    check(P.prone, 'low ceiling keeps player prone');
    roof.minY = 1.4; tick(30);
    check(!P.prone && P.crouching, 'crouch clearance');
    World.colliders.pop(); tick(40);
    check(!P.crouching, 'stand clearance');
    check(metal('footstep').some((s) => s.crawl), 'crawl contact');
    sounds.length = 0;
    key('Space', true); tick(5); key('Space', false);
    const phase = P.bobPhase;
    key('KeyW', true);
    for (let i = 0; i < 60 && !P.grounded; i++) tick(1);
    check(P.grounded && P.landDip > 0 && P.bobPhase === phase, 'landing without air steps');
    key('KeyW', false); tick(45);
    check(P.landDip < 0.001, 'landing recovers');
    check(metal('jump').length === 1 && metal('land').length === 1, 'takeoff and landing on metal');
    // A rail is no floor: a slow jump that comes down on one slides off it instead of being thrown, and a longer one clears it
    World.addCollider(0, 0.575, 2, 4, 1.15, 0.06);
    for (const fps of [30, 60, 120]) for (const ms of [150, 200, 250, 300, 1000]) {
      Player.spawnAt({ x: 0, z: 2.42, yaw: 0 });
      tick(1, fps);
      let thrown = 0;
      key('Space', true); key('KeyW', true);
      for (let i = 0; i < fps; i++) {
        if (i === Math.round(ms / 1000 * fps)) key('KeyW', false);
        const z = P.pos.z, v = Math.abs(P.vel.z);
        tick(1, fps);
        if (!i) key('Space', false);
        thrown = Math.max(thrown, Math.abs(P.pos.z - z) * fps - Math.max(v, Math.abs(P.vel.z)));
      }
      key('KeyW', false);
      check(thrown < 4 && P.grounded && P.pos.y === 0 && (ms < 1000 ? Math.abs(P.pos.z - 2) : 2 - P.pos.z) > 0.4, 'off a rail after ' + ms + ' ms of walking at ' + fps);
    }
    World.colliders.pop();
    Player.spawnAt({ x: 0, z: 2, yaw: 0 }); tick(4);
    sounds.length = 0;
    Player.throwGrenade(); tick(45);
    check(sounds.map((s) => s.name).join() === 'nade_pin,nade_throw', 'pin then release');
    Sfx.play = play;
    Effects.clear();
    const taps = [];
    const drop = (x, y, vx, vy) => {
      Effects.spawnGrenade(origin.clone().set(x, y, 0), origin.clone().set(vx, vy, 0), 'player');
      Effects.update(0.02, () => {}, (_, surface, speed) => taps.push({ surface, speed }));
      Effects.clear();
    };
    drop(0, 0.09, 0, -5);
    check(taps.length === 1 && taps[0].surface === 'metal' && taps[0].speed > 5, 'one metal bounce');
    drop(0, 0.07, 10, -0.1);
    check(taps.length === 1, 'no hard bounce from sliding');
    World.addCollider(2, 0.5, 0, 1, 1, 1, 0, { surface: 'wood', topSurface: 'fabric' });
    drop(2, 1.09, 0, -4);
    check(taps.length === 2 && taps[1].surface === 'fabric', 'top material on bounce');
    return checks;
  });
  assert.deepEqual(errors, []);
  console.log(results.length, 'passed', results);
} finally { await browser.close(); }
