/**
 * Looks for holes in the soldiers: places where you see the inside of the mesh (a back face nearer than
 * any front face) from outside.
 *
 *   node characters/holes.mjs [outdir]
 *
 * Draws the head and the whole soldier from all round, near and far versions, in several poses, with back
 * faces in red, and counts the red pixels. Saves a normal and a red/grey sheet of each case. Exit 1 if any
 * view shows more than LIMIT of the soldier's pixels from the inside.
 */
import fs from 'fs';
import { openGame, outDir } from '../lib/game.mjs';

const LIMIT = 0.0025;   // a few pixels where cloth folds into itself behind a bent knee are no hole
const out = outDir('holes', process.argv[2]);
fs.mkdirSync(out, { recursive: true });
const { browser, page, errors, threeUrl } = await openGame({ map: 'aeroporto', width: 1600, height: 1200 });
const { shots, rows } = await page.evaluate(async (threeUrl) => {
  const THREE = await import(threeUrl);
  const { Characters } = await import('/src/characters/characters.js');
  const A = window.airblops, T = A.S.three, R = T.renderer;
  A.S.player.god = true; A.S.game.paused = true;
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x8a929a); sc.environment = T.scene.environment;
  const d = new THREE.DirectionalLight(0xfff2dd, 1.3); sc.add(d, d.target);
  sc.onBeforeRender = () => window.airblops.World.lightFrom(cam, 1, { sky: new THREE.Color(0xdfe8f5).multiplyScalar(1).toArray(), ground: new THREE.Color(0x777068).multiplyScalar(1).toArray() });
  const flag = (skinning, back) => new THREE.ShaderMaterial({
    skinning, defines: { BACK: String(back) }, side: THREE.DoubleSide,
    vertexShader: '#include <common>\n#include <skinning_pars_vertex>\nvoid main() {\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n#include <project_vertex>\n}',
    fragmentShader: 'void main() { gl_FragColor = gl_FrontFacing || !BACK ? vec4(0.0, 0.5, 0.0, 1.0) : vec4(1.0, 0.0, 0.0, 1.0); }'
  });
  const red = flag(true, true), plainSkin = flag(true, false), plain = flag(false, false), cam = new THREE.PerspectiveCamera(20, 4 / 3, 0.05, 50);
  const poses = { aim: ['m4a1', {}], up: ['m4a1', { pitch: 0.8 }], down: ['m4a1', { pitch: -0.8 }], pistol: ['usp', {}], crouch: ['awp', { crouch: 1 }], run: ['mp5k', { speed: 5.6 }, 0], run2: ['mp5k', { speed: 5.6 }, 1.57], run3: ['mp5k', { speed: 5.6 }, 3.14], run4: ['mp5k', { speed: 5.6 }, 4.71], dead: ['m4a1', { dead: true, deathT: 2, deathStyle: 0 }] };
  const W = 400, H = 300, RT = new THREE.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4), shots = {}, rows = [];
  for (const far of [false, true]) for (const [name, [gun, pose, phase = 0]] of Object.entries(poses)) {
    const g = Characters.create('C', gun, 0); sc.add(g);
    Object.assign(g.userData.rig, { phase, time: 0 });   // (random otherwise: the same stride every run)
    const real = T.camera.position.clone(); T.camera.position.set(0, 1, far ? 400 : -3);
    for (let k = 0; k < 40; k++) Characters.animate(g.userData.rig, 0.016, pose);
    T.camera.position.copy(real); g.updateMatrixWorld(true);
    const head = g.userData.rig.head.getWorldPosition(new THREE.Vector3()); head.y += 0.1;
    for (const [part, at, dist] of [['head', head, 1.25], ['body', new THREE.Vector3(0, name === 'dead' ? 0.3 : 0.95, 0), 6.5]]) {
      const c = document.createElement('canvas'); c.width = W * 4; c.height = H * 6; const x = c.getContext('2d');
      let worst = 0, where = '';
      for (let e = 0; e < 3; e++) for (let a = 0; a < 8; a++) {
        if (part === 'body' && name === 'dead' && e === 0) continue;
        const el = [-0.5, 0.05, 0.6][e], az = a * Math.PI / 4;
        cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(at);
        cam.lookAt(at); d.position.copy(cam.position).add(new THREE.Vector3(0.5, 1, 0)); d.target.position.copy(at);
        const cx = (a % 4) * W, cy = (e * 2 + (a >> 2)) * H;
        R.setRenderTarget(null); R.render(sc, cam); x.drawImage(R.domElement, cx, cy, W, H);
        // (only the soldier counts: the gun's models have inside faces of their own)
        const was = []; g.traverse((o) => { if (o.isMesh && o.visible) { was.push([o, o.material]); o.material = !o.isSkinnedMesh ? plain : o.geometry.attributes.sA ? red : plainSkin; } });
        const bg = sc.background; sc.background = null; R.setRenderTarget(RT); R.setClearColor(0, 0); R.clear(); R.render(sc, cam);
        R.readRenderTargetPixels(RT, 0, 0, W, H, px); R.setRenderTarget(null); sc.background = bg; was.forEach(([o, m]) => { o.material = m; });
        let r = 0, n = 0; const mark = x.getImageData(cx, cy, W, H);
        for (let i = 0; i < W * H; i++) if (px[i * 4 + 3]) { n++; if (px[i * 4] > 128) { r++; const j = ((H - 1 - Math.floor(i / W)) * W + i % W) * 4; mark.data[j] = 255; mark.data[j + 1] = 0; mark.data[j + 2] = 0; } }
        const key = `${far ? 'far' : 'near'}-${name}-${part}`;
        shots[key] = shots[key] || c; shots[`${key}-red`] = shots[`${key}-red`] || Object.assign(document.createElement('canvas'), { width: c.width, height: c.height });
        shots[`${key}-red`].getContext('2d').putImageData(mark, cx, cy);
        if (n && r / n > worst) { worst = r / n; where = `turn ${a * 45}°, height ${el}`; }
      }
      rows.push([`${far ? 'far' : 'near'} ${name} ${part}`, worst, where]);
    }
    Characters.dispose(g);
  }
  for (const k of Object.keys(shots)) shots[k] = shots[k].toDataURL('image/jpeg', 0.9);
  return { shots, rows };
}, threeUrl);
for (const [k, v] of Object.entries(shots)) fs.writeFileSync(`${out}/${k}.jpg`, Buffer.from(v.split(',')[1], 'base64'));
let bad = 0;
for (const [k, v, where] of rows) { const fail = v > LIMIT; bad += fail; console.log(`${fail ? 'HOLE' : 'ok  '} ${k}: ${(v * 100).toFixed(2)}% ${where}`); }
console.log(out, errors.length ? { errors: errors.slice(0, 8) } : '');
await browser.close();
process.exit(bad || errors.length ? 1 : 0);
