/**
 * The camera that watches a teammate in co-op zombies (zombies/spectate.js), in tight places. One browser, no server:
 * a made-up teammate walks set paths with the game's own movement, at a walk, sending snapshots 20 times a second,
 * while the camera follows, 60 steps a second whatever the machine's speed.
 *
 *   node match/watchcam.mjs [map|all] [outdir]       all three maps; with an outdir, pictures of a few places there
 *
 * For each path: the share of steps in which their body is hidden (the camera is too close), and in which neither their
 * head nor their chest shows; the nearest the camera came to their eyes; its largest move in one step, and the same
 * with their own walking and turning taken off (`jump`: what the walls did); steps with a wall between the camera and
 * them, or with the camera's near plane in something solid. Then the ray casts and the time of a step. Exits 1 on a
 * path the teammate can't walk, a camera in or behind something, a body lost for long or a sudden jump.
 * (A jump or two under 1 m is allowed where they turn fast with walls all round: the flight deck, the bus.)
 */
import fs from 'node:fs';
import { openGame, sleep } from '../lib/game.mjs';

const F = 4.15;                                                // the A350's cabin floor
const turnRound = (x, y, z) => ({ at: [x, y, z], spin: 4 });   // on the spot, all the way round in 4 s
/** Waypoints [x, y, z]; the first is where they start. `spin`: they stand and look all the way round instead. */
const PATHS = {
  aeroporto: {
    'left aisle aft': { pts: [[19, F, -1.1], [-21, F, -1.1]] },
    'left aisle forward': { pts: [[-21, F, -1.1], [19, F, -1.1]] },
    'right aisle aft': { pts: [[19, F, 1.1], [-21, F, 1.1]] },
    'right aisle forward': { pts: [[-21, F, 1.1], [19, F, 1.1]] },
    'cockpit door, in': { pts: [[17, F, -1.1], [21, F, -1.1], [21.4, F, 0], [24.5, F, 0.1]] },
    'cockpit door, out': { pts: [[24.5, F, 0.1], [21.4, F, 0], [21, F, 1.1], [17, F, 1.1]] },
    'flight deck, middle': turnRound(24.45, F, 0.1),
    'flight deck, right': turnRound(24.45, F, 1.1),
    'flight deck, left': turnRound(24.45, F, -1.2),
    'cross-aisle 1': { pts: [[16, F, -1.1], [21.2, F, -1.1], [21.2, F, 1.1], [16, F, 1.1]] },
    'cross-aisle 2': { pts: [[14, F, 1.1], [9.2, F, 1.1], [9.2, F, -1.1], [4, F, -1.1]] },
    'cross-aisle 3': { pts: [[-4, F, -1.1], [-9.4, F, -1.1], [-9.4, F, 1.1], [-15, F, 1.1]] },
    'cross-aisle 4': { pts: [[-15, F, 1.1], [-20.6, F, 1.1], [-20.6, F, -1.1], [-15, F, -1.1]] },
    'jet bridge, in': { pts: [[21.2, F, -21], [21.2, F, -1.1], [16, F, -1.1]] },
    'jet bridge, out': { pts: [[16, F, -1.1], [21.2, F, -1.1], [21.2, F, -21]] },
    'apron, by the trucks': { pts: [[-33, 0, 0], [-33, 0, 12], [-33, 0, -12], [-33, 0, 0]] },
    'apron, in the open': { pts: [[-43, 0, 1], [-37, 0, -2], [-39, 0, -4], [-41, 0, 1]] }
  },
  ponte: {
    'the bus': { pts: [[-4, 0, 0], [0, 0.42, 0], [0, 0.42, -4.4], [-0.75, 0.42, -4.4], [-0.75, 2.46, -1], [-0.1, 2.46, -1], [-0.1, 2.46, 2.8]] },
    'Alpha house stairs': { pts: [[-19.5, 0, -5.5], [-21.2, 0, -5.5], [-28.2, 3.4, -5.5], [-28, 3.4, -2.8]] }
  },
  oriente: {
    'suburban train': { pts: [[-17.5, 0.42, -2], [-17.5, 0.42, -5.9], [-1, 0.42, -5.9], [-0.5, 0.42, -2]] },
    'the cafe': { pts: [[17.4, 0.42, -13.4], [17.4, 0.42, -16.9], [15.2, 0.42, -17.4], [19.6, 0.42, -16.9]] }
  }
};
/** Pictures: [name, map, x, y, z, the way they face]. AFT and FWD along the A350, L and R to its sides. */
const FWD = -Math.PI / 2, AFT = Math.PI / 2, L = 0, R = Math.PI;
const SHOTS = [
  ['aisle-left-aft', 'aeroporto', -5, F, -1.1, AFT], ['aisle-left-forward', 'aeroporto', -5, F, -1.1, FWD],
  ['cockpit-door-in', 'aeroporto', 23.2, F, 0, FWD], ['cockpit-door-out', 'aeroporto', 23.2, F, 0, AFT],
  ['flight-deck-forward', 'aeroporto', 24.45, F, 0.1, FWD], ['flight-deck-aft', 'aeroporto', 24.45, F, 0.1, AFT],
  ['flight-deck-left', 'aeroporto', 24.45, F, 0.1, L], ['flight-deck-right', 'aeroporto', 24.45, F, 1.1, R],
  ['apron', 'aeroporto', -40, 0, 0, AFT], ['bus', 'ponte', 0, 0.42, -3, 0], ['train', 'oriente', -12, 0.42, -5.9, FWD]
];

const only = process.argv[2] && process.argv[2] !== 'all' ? [process.argv[2]] : Object.keys(PATHS), dir = process.argv[3];
if (dir) fs.mkdirSync(dir, { recursive: true });
let bad = 0;
for (const map of only) {
  const { browser, page, errors } = await openGame({ map, mode: 'ZM', quality: dir ? 'HIGH' : 'LOW', width: 1100, height: 620 });
  try {
    await page.evaluate(async () => {
      const A = window.airblops, { S, Net, World, Zombies, Horde } = A, P = S.player;
      // the game's own instances: the addresses it loaded them from
      const own = (file) => import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => new URL(n).pathname === file) || file);
      const { createRemotePlayer, animateRemotePlayer } = await own('/src/net/remote-players.js'), { Spectate } = await own('/src/zombies/spectate.js');
      S.admin.freeze = true; Horde.reset(); Zombies.admin.doors(); P.god = true;
      const p = createRemotePlayer(S.three.scene, 'mate', { name: 'Ana', team: 'A', weaponId: 'm4a1', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, step: 0, hp: 100, lvl: 1, mode: 'zm', inMatch: true, dead: false, crouch: false, prone: false });
      Net.peers.set('mate', p);
      Net.update = (dt) => { p.group.visible = true; animateRemotePlayer(p, dt); };   // (offline it does nothing)
      P.dead = true; P.respawnTimer = 1e9;
      const V = P.pos.constructor, cam = S.three.camera, { PHYS } = A.Config, DT = 1 / 60;
      let rays = 0;
      const cast = World.raycast;
      World.raycast = (...a) => { rays++; return cast(...a); };
      const place = (x, y, z, yaw) => {
        p.pos.set(x, y, z); p.targetPos.copy(p.pos); p.yaw = p.targetYaw = yaw; p.pitch = 0;
        Spectate.stop(); P.dead = true;
        for (let i = 0; i < 150; i++) { Net.update(DT); Spectate.update(DT); }
      };
      const local = (v, eye) => { const s = Math.sin(cam.rotation.y), c = Math.cos(cam.rotation.y), d = v.clone().sub(eye); return new V(d.x * c - d.z * s, d.y, d.x * s + d.z * c); };
      const solid = () => {   // the near plane's corners, and the camera itself
        const h = cam.near * Math.tan(cam.fov * Math.PI / 360), w = h * cam.aspect;
        const pts = [cam.position, ...[[-w, -h], [w, -h], [-w, h], [w, h]].map(([x, y]) => new V(x, y, -cam.near).applyQuaternion(cam.quaternion).add(cam.position))];
        return pts.some((q) => q.y < 0 || World.colliders.some((c) => {
          if (!c.shot && !c.view) return false;
          const x = q.x - c.cx, z = q.z - c.cz;
          return Math.abs(x * c.cos - z * c.sin) < c.hx && Math.abs(x * c.sin + z * c.cos) < c.hz && Math.abs(q.y - c.cy) < c.hy;
        }));
      };
      const shows = (up) => {
        const q = p.pos.clone(); q.y += up;
        const n = q.clone().project(cam);
        return n.z < 1 && Math.abs(n.x) < 1 && Math.abs(n.y) < 1 && World.lineClear(cam.position, q);
      };
      window.watch = {
        place,
        run(path) {
          const pts = path.pts || [path.at], pos = new V(...pts[0]);
          const facing = (a, b) => Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
          let yaw = pts[1] ? facing(pts[0], pts[1]) : 0, velY = 0, k = 1, still = 0, t = 0;
          place(pos.x, pos.y, pos.z, yaw);
          const r = { steps: 0, hidden: 0, lost: 0, near: 99, far: 0, move: 0, jump: 0, jumps: 0, walled: 0, inside: 0, held: null, rays: 0, maxRays: 0, ms: 0, where: null };
          const was = cam.position.clone(), eye = p.pos.clone();
          let wasLocal = null;
          while (path.spin ? t < path.spin : k < pts.length) {
            t += DT;
            if (path.spin) yaw += 2 * Math.PI * DT / path.spin;
            else {
              const [x, , z] = pts[k], d = Math.hypot(x - pos.x, z - pos.z);
              if (d < 0.12) { k++; still = 0; continue; }
              if ((still += DT) > 14) { r.held = `held up at ${pos.toArray().map((v) => v.toFixed(2))} on the way to ${pts[k]}`; break; }
              const step = Math.min(4.8 * DT, d), to = facing(pos.toArray(), pts[k]), turn = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw));
              yaw += Math.sign(turn) * Math.min(Math.abs(turn), 6 * DT);        // (a quick turn of the mouse: 90 degrees in a quarter of a second)
              if (Math.abs(turn) < 1.2) { pos.x += (x - pos.x) / d * step; pos.z += (z - pos.z) / d * step; }
              velY -= PHYS.gravity * DT; pos.y += velY * DT;
              velY = World.resolveMovement(pos, PHYS.playerRadius, PHYS.standHeight, velY).velY;
            }
            if (r.steps % 3 === 0) { p.targetPos.copy(pos); p.targetYaw = yaw; }   // a snapshot
            Net.update(DT);
            rays = 0;
            const t0 = performance.now();
            Spectate.update(DT);
            r.ms += performance.now() - t0; r.rays += rays; r.maxRays = Math.max(r.maxRays, rays);
            cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
            eye.copy(p.pos).y += 1.62;
            const d = cam.position.distanceTo(eye), loc = local(cam.position, eye);
            r.steps++;
            if (!p.group.visible) r.hidden++;
            if (!p.group.visible || !(shows(1.62) || shows(1.25))) r.lost++;
            if (d < r.near) r.near = d;
            r.far = Math.max(r.far, d);
            if (!World.lineClear(eye, cam.position)) r.walled++;
            if (solid()) r.inside++;
            r.move = Math.max(r.move, cam.position.distanceTo(was));
            if (wasLocal) {
              const j = loc.distanceTo(wasLocal);
              if (j > 0.3) r.jumps++;
              if (j > r.jump) { r.jump = j; r.where = `${p.pos.toArray().map((v) => v.toFixed(1))} yaw ${cam.rotation.y.toFixed(1)}`; }
            }
            was.copy(cam.position); wasLocal = loc;
          }
          return r;
        }
      };
    });
    console.log(`\n${map}\n${'path'.padEnd(22)}steps  hidden  not seen  nearest  farthest  largest move  jump (over 0.3)  behind a wall  in solid`);
    let steps = 0, rays = 0, ms = 0, maxRays = 0;
    for (const [name, path] of Object.entries(PATHS[map])) {
      const r = await page.evaluate((path) => window.watch.run(path), path), pc = (n) => `${Math.round(100 * n / r.steps)}%`;
      const fail = r.held || r.walled || r.inside || r.lost > r.steps * 0.15 || r.jumps > 2 || r.jump > 1;
      if (fail) bad++;
      console.log(`${name.padEnd(22)}${String(r.steps).padStart(5)}${pc(r.hidden).padStart(8)}${pc(r.lost).padStart(10)}${r.near.toFixed(2).padStart(9)}${r.far.toFixed(2).padStart(10)}${r.move.toFixed(2).padStart(14)}${`${r.jump.toFixed(2)} (${r.jumps})`.padStart(17)}${String(r.walled).padStart(15)}${String(r.inside).padStart(10)}  ${fail ? `FAIL ${r.held || (r.jumps ? `largest jump at ${r.where}` : '')}` : 'ok'}`);
      steps += r.steps; rays += r.rays; ms += r.ms; maxRays = Math.max(maxRays, r.maxRays);
    }
    console.log(`ray casts a step: ${(rays / steps).toFixed(1)} on average, ${maxRays} at most; ${(ms / steps * 1000).toFixed(0)} us a step`);
    if (dir) for (const [name, , ...at] of SHOTS.filter((s) => s[1] === map)) {
      await page.evaluate((at) => window.watch.place(...at), at); await sleep(700);
      await page.screenshot({ path: `${dir}/${name}.png` });
    }
    errors.forEach((e) => console.log('page error:', e));
    bad += errors.length;
  } finally { await browser.close(); }
}
console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
