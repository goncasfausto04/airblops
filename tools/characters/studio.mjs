/**
 * Pictures of the soldiers (characters/) in a neutral studio: line-ups, close-ups, gaits, deaths.
 *
 *   node characters/studio.mjs [shots] [outdir]
 *
 * shots: a comma list of names below (default: all). Prints each soldier's draw calls and triangles and
 * how long the shared meshes took to build. Works on older versions of Characters too (before and after).
 */
import fs from 'fs';
import { openGame, outDir } from '../lib/game.mjs';

const want = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : null;
const out = outDir('characters', process.argv[3]);
fs.mkdirSync(out, { recursive: true });
const { browser, page, errors, threeUrl } = await openGame({ map: 'aeroporto', width: 1500, height: 900 });
const result = await page.evaluate(async (threeUrl, want) => {
  const THREE = await import(threeUrl);
  const { Characters } = await import('/src/characters/characters.js');
  const A = window.airblops, T = A.S.three, R = T.renderer;
  A.S.player.god = true; A.S.game.paused = true;
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x8a929a); sc.environment = T.scene.environment;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  sc.onBeforeRender = () => window.airblops.World.lightFrom(cam, 1, { sky: new THREE.Color(0xdfe8f5).multiplyScalar(0.7).toArray(), ground: new THREE.Color(0x555048).multiplyScalar(0.7).toArray() });
  const d = new THREE.DirectionalLight(0xfff2dd, 1.6); d.position.set(-3, 6, -5); d.castShadow = true; d.shadow.mapSize.set(2048, 2048);
  Object.assign(d.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); d.shadow.bias = -0.0004; d.shadow.normalBias = 0.01; sc.add(d, d.target);
  const cam = new THREE.PerspectiveCamera(30, 1500 / 900, 0.05, 100);
  const M = (skin, gun, pose = {}, frames = 40, tone = 0, phase = 0) => ({ skin, gun, pose, frames, tone, phase });
  const one = [M('A', 'm4a1')], guns = Object.keys(A.Config.WEAPONS);
  const views = { front: [[-0.5, 1.25, -5], [0, 0.95, 0], 25], side: [[-5, 1.2, -0.4], [0, 0.95, -0.2], 25], back: [[1.6, 1.4, 4.8], [0, 0.95, 0], 25], right: [[4, 1.5, -3], [0, 0.95, -0.1], 25],
    torso: [[-0.9, 1.5, -2.2], [0, 1.2, 0], 30], face: [[-0.45, 1.7, -1.15], [0, 1.62, 0], 26], hands: [[-1.1, 1.75, -0.9], [0, 1.45, -0.35], 34], boots: [[-0.9, 0.5, -1.5], [0, 0.22, 0], 30], rear: [[0.7, 1.75, 1.6], [0, 1.3, 0], 34] };
  const all = {}; Object.entries(views).forEach(([k, v]) => { all[k] = [one, v]; });
  for (const gun of ['m4a1', 'm249']) all[gun + 'Grip'] = [[{ ...M('A', gun), look: { grip: 'foregrip' } }], views.hands];
  const wide = (n, y = 1.2, z = -6.5) => [[0, y, z], [0, 0.95, 0], 2 * Math.atan((n * 1.15 / 2 + 0.2) / (1500 / 900) / Math.abs(z)) * 180 / Math.PI];
  all.skins = [['A', 'B', 'C', 'D', 'E'].map((s, i) => M(s, guns[i % guns.length], {}, 40, i)), wide(5)];
  all.far = [['A', 'B', 'C', 'D', 'E'].map((s) => ({ ...M(s, 'm4a1'), far: true })), wide(5)];
  all.guns = [guns.slice(0, 5).map((g) => M('C', g)), wide(5)];
  all.guns2 = [guns.slice(5).map((g) => M('D', g)), wide(guns.length - 5)];
  const sideways = (poses) => [poses.map((p) => ({ ...p, turn: Math.PI / 2 })), wide(poses.length)];
  all.run = sideways([0, 1, 2, 3, 4, 5].map((i) => M('B', 'm4a1', { speed: 5.6 }, 1, 0, i * 1.047)));
  all.walk = sideways([0, 1, 2, 3, 4, 5].map((i) => M('B', 'm4a1', { speed: 2.4 }, 1, 0, i * 1.047)));
  all.moves = [[M('C', 'm4a1', { crouch: 1 }), M('C', 'awp', { speed: 2, crouch: 1 }), M('C', 'm4a1', { speed: 4, moveAng: 1.57 }), M('C', 'm4a1', { speed: 4, moveAng: 3.1 }), M('C', 'm4a1', { pitch: 0.7 }), M('C', 'm4a1', { pitch: -0.7 }), M('C', 'm4a1', { lean: 1 })], wide(7)];
  all.prone = [[M('A', 'm4a1', { prone: true })], [[-3.1, 0.8, -0.4], [0, 0.35, 0.12], 30]];
  all.crawl = [[M('A', 'm4a1', { prone: true, speed: 1.3 })], [[1.45, 0.85, -2.2], [0, 0.32, 0], 24]];
  all.crouch = sideways([M('C', 'm4a1', { crouch: 1 }), M('C', 'usp', { crouch: 1 }), M('C', 'awp', { speed: 2, crouch: 1 }), M('C', 'm4a1', { pitch: 0.7 }), M('C', 'm4a1', { pitch: -0.7 })]);
  all.bodies = [[0, 1, 2].map((s) => ({ ...M('B', 'm4a1', { dead: true, deathT: 2, deathStyle: s }), gap: 2 })), [[0.5, 2.4, -5], [0, 0.1, 0], 44]];
  all.dead = [[0.15, 0.4, 2].flatMap((t) => [0, 1, 2].map((s) => M('E', 'm4a1', { dead: true, deathT: t, deathStyle: s }))).slice(0, 9).map((m) => ({ ...m, gap: 1.5 })), [[0, 3.2, -9], [0, 0.5, 0], 60]];
  const t0 = performance.now(); Characters.dispose(Characters.create('A', 'm4a1', 0)); const buildMs = Math.round(performance.now() - t0);
  for (const g of ['usp', 'glock', 'm9', 'shuriken', 'awp', 'm249', 'm870', 'spas12', 'mp5k', 'ump45', 'bizon', 'deagle']) all[g] = [[M('C', g)], [[-1.4, 1.7, -1.9], [0, 1.35, -0.25], 34]];
  const shots = {}, stats = {}, size = R.getSize(new THREE.Vector2());
  for (const [name, [list, [from, to, fov]]] of Object.entries(all)) {
    if (want && !want.includes(name)) continue;
    const gs = list.map((m, i) => {
      const g = Characters.create(m.skin, m.gun, m.tone, m.look), gap = m.gap || 1.15;
      g.position.set(-(i - (list.length - 1) / 2) * gap, 0, 0); g.rotation.y = m.turn || 0;
      g.userData.rig.phase = m.phase; sc.add(g);
      const real = T.camera.position.clone(); T.camera.position.set(g.position.x, 1, m.far ? 400 : -3);
      for (let k = 0; k < m.frames; k++) Characters.animate(g.userData.rig, 0.016, m.pose);
      T.camera.position.copy(real);
      return g;
    });
    cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(...from); cam.lookAt(...to);
    R.setRenderTarget(null); R.clear(); R.shadowMap.needsUpdate = true; R.render(sc, cam);
    shots[name] = R.domElement.toDataURL('image/jpeg', 0.92);
    let calls = 0, tris = 0;
    gs[0].traverseVisible((o) => { if (o.isSkinnedMesh) { calls++; tris += (o.geometry.index || o.geometry.attributes.position).count / 3; } });
    stats[name] = [calls, tris];
    gs.forEach((g) => Characters.dispose(g));
  }
  return { shots, stats, buildMs, size: [size.x, size.y] };
}, threeUrl, want);
for (const [k, v] of Object.entries(result.shots)) fs.writeFileSync(`${out}/${k}.jpg`, Buffer.from(v.split(',')[1], 'base64'));
console.log(`built in ${result.buildMs} ms; [draw calls, triangles] of the first soldier:`, JSON.stringify(result.stats), `\n${out}`, errors.length ? { errors: errors.slice(0, 8) } : '');
await browser.close();
process.exit(errors.length ? 1 : 0);
