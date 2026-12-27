/**
 * A gun on its own on a plain background with even light, to judge the model (the game's light leaves one
 * side of it dark): one sheet per gun, both sides, above, below, and from the front and the rear. A long
 * gun's sides come in two halves, so the details are large enough to see. No hands.
 *
 *   node viewmodel/bench.mjs [ids] [outdir]          e.g. node viewmodel/bench.mjs awp,deagle
 *
 * LOOK='{"skin":"desert","sight":"holo"}' puts a look on it. WORLD=1 shows the soldiers' simpler version.
 * BACK=0.027 draws a pistol with its slide run back that far (metres).
 * AT='[x,y,z]' FROM='[dx,dy,dz]' SPAN=0.2: a single close-up instead (gun coordinates, metres across).
 * Exits 1 on a page error.
 */
import fs from 'fs';
import { openGame, outDir } from '../lib/game.mjs';

const ids = (process.argv[2] || 'm4a1').split(','), out = outDir('bench', process.argv[3]);
fs.mkdirSync(out, { recursive: true });
const E = process.env, json = (v) => (v ? JSON.parse(v) : null);
const { browser, page, errors, threeUrl } = await openGame({ map: 'aeroporto', width: 1400, height: 1200, start: false });
const shots = await page.evaluate(async (threeUrl, ids, look, world, at, from, span, back) => {
  const THREE = await import(threeUrl);
  const { Weapons } = await import('/src/weapons/index.js');
  const T = window.airblops.S.three, R = T.renderer, W = 1400, H = 1200;
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x9aa2aa); 
  // a plain bright room to reflect (the game's own is dark): white walls, a light panel above, a grey floor
  const room = new THREE.Scene(), wall = (c, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.BackSide });
  room.add(new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), [wall(0xc8d2de, 0.75), wall(0xc8d2de, 0.75), wall(0xffffff, 1.6), wall(0x8a8580, 0.5), wall(0xb8bcc2, 0.6), wall(0xb8bcc2, 0.6)]));
  const pm = new THREE.PMREMGenerator(R); sc.environment = pm.fromScene(room, 0.04).texture;
  sc.onBeforeRender = () => window.airblops.World.lightFrom(cam, 1, { sky: new THREE.Color(0xe6eefa).multiplyScalar(0.6).toArray(), ground: new THREE.Color(0x8a8680).multiplyScalar(0.6).toArray() });
  const key = new THREE.DirectionalLight(0xfff4e2, 1.5); sc.add(key, key.target);
  const cam = new THREE.PerspectiveCamera(16, 1, 0.01, 50), res = {};
  for (const id of ids) {
    const g = world ? Weapons.build(id, false, look) : Weapons.display(id, look);
    const slide = back && g.getObjectByName('slide'); if (slide) slide.position.z += back;
    sc.add(g); g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), L = b.max.z - b.min.z, long = L > 0.5;
    const rear = [c.x, c.y, b.max.z - L * 0.26], front = [c.x, c.y, b.min.z + L * 0.26], mid = c.toArray();
    const half = L * 0.6, all = L * 1.06;
    const V = at ? [[at, from || [-1, 0, 0], span]]
      : long ? [[front, [-1, 0.12, 0], half], [rear, [-1, 0.12, 0], half], [rear, [1, 0.12, 0], half], [front, [1, 0.12, 0], half],
        [rear, [-0.55, 0.75, 0.6], half], [front, [0.6, 0.4, -0.7], half * 0.8], [mid, [-0.4, -1, 0.1], all], [mid, [-1, 0, 0], all]]
        : [[mid, [-1, 0.1, 0], all * 1.15], [mid, [1, 0.1, 0], all * 1.15], [mid, [-0.55, 0.6, 0.7], all], [mid, [0.6, 0.35, -0.7], all],
          [mid, [-0.5, -1, 0.3], all], [mid, [-0.6, 0.3, -0.7], all]];
    const n = V.length, cols = n > 1 ? 2 : 1, rows = Math.ceil(n / cols), w = W / cols, h = H / rows;
    R.setRenderTarget(null); R.setScissorTest(true); R.shadowMap.needsUpdate = true;
    V.forEach(([t, f, s], i) => {
      const dir = new THREE.Vector3(...f).normalize(), p = new THREE.Vector3(...t);
      cam.aspect = w / h; cam.updateProjectionMatrix();
      cam.position.copy(p).addScaledVector(dir, s / cam.aspect / 2 / Math.tan(cam.fov * Math.PI / 360)); cam.lookAt(p);
      key.position.copy(p).add(new THREE.Vector3(dir.x * 2 + dir.z * 1.5, 3, dir.z * 2 - dir.x * 1.5)); key.target.position.copy(p); key.target.updateMatrixWorld();
      const x = (i % cols) * w, y = H - (Math.floor(i / cols) + 1) * h;
      R.setViewport(x, y, w, h); R.setScissor(x, y, w, h); R.clear(); R.render(sc, cam);
    });
    res[id] = R.domElement.toDataURL('image/jpeg', 0.92);
    R.setScissorTest(false); R.setViewport(0, 0, W, H); sc.remove(g);
  }
  return res;
}, threeUrl, ids, json(E.LOOK), E.WORLD === '1', json(E.AT), json(E.FROM), +(E.SPAN || 0.2), +E.BACK || 0);
for (const [id, v] of Object.entries(shots)) fs.writeFileSync(`${out}/${id}.jpg`, Buffer.from(v.split(',')[1], 'base64'));
console.log(`${ids} in ${out}`, errors.length ? errors.slice(0, 6) : '');
await browser.close();
process.exit(errors.length ? 1 : 0);
