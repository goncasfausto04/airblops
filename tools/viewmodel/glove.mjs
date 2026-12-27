/**
 * A glove on its own (no gun, no match), from six sides on a plain background: for judging its shape,
 * panels and creases while changing hands.js or glove-material.js.
 *
 *   node viewmodel/glove.mjs [poses] [side] [outdir]      e.g. node viewmodel/glove.mjs open,m4L -1
 *
 * A pose is a name from poses.js, or "open" (a relaxed open hand). One PNG a pose. It also prints the
 * meshing time, and exits 1 on a page error (a shader that doesn't compile).
 */
import fs from 'fs';
import { openGame, outDir } from '../lib/game.mjs';

const poses = (process.argv[2] || 'open').split(','), side = +(process.argv[3] || 1);
const out = outDir('glove', process.argv[4]);
fs.mkdirSync(out, { recursive: true });
const { browser, page, errors, threeUrl } = await openGame({ width: 1500, height: 1000, start: false });
for (const pose of poses) {
  const res = await page.evaluate(async (threeUrl, pose, side) => {
    const THREE = await import(threeUrl), { POSES } = await import('/src/weapons/poses.js'), { makeHand } = await import('/src/weapons/hands.js');
    POSES.open = { f: [[0.2, 0.25, 0.15], [0.22, 0.3, 0.2], [0.26, 0.34, 0.2], [0.3, 0.34, 0.2]], thumb: [0.2, 0.25], spread: 0.06, thumbRoot: [-0.018, 0.0405, -0.044], thumbDir: [-0.3, 0.42, -0.86], thumbRoll: 0.9 };
    document.querySelectorAll('body > *').forEach((e) => { e.style.display = 'none'; });
    const W = 1500, H = 1000, r = window.__r || (window.__r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }));
    r.setSize(W, H); r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.domElement.style.cssText = 'display:block;position:fixed;inset:0;z-index:99999';
    document.body.appendChild(r.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8d969c);
    scene.onBeforeRender = () => window.airblops.World.lightFrom(cam, 1, { sky: new THREE.Color(0xdfe8ff).multiplyScalar(0.75).toArray(), ground: new THREE.Color(0x6a5d4c).multiplyScalar(0.75).toArray() });
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.9); scene.add(sun, sun.target);
    const t = performance.now(), hand = makeHand(side, pose), ms = performance.now() - t;
    scene.add(hand);
    const c = new THREE.Vector3(-0.012, side * 0.008, -0.075), cam = new THREE.PerspectiveCamera(26, 1, 0.01, 5);
    r.setScissorTest(true);
    // back, palm, thumb side, little-finger side, from the fingertips, three-quarter back
    [[1, 0, 0], [-1, 0, 0], [0, side, 0], [0, -side, 0], [-0.25, side * 0.5, -1], [0.8, side * 0.6, 0.45]].forEach((d, i) => {
      const dir = new THREE.Vector3(...d).normalize();
      cam.up.set(Math.abs(d[2]) === 1 ? 1 : 0, 0, Math.abs(d[2]) === 1 ? 0 : -1);
      cam.position.copy(c).addScaledVector(dir, 0.44); cam.lookAt(c); cam.updateMatrixWorld();
      sun.position.set(-0.6, 0.9, 1).applyQuaternion(cam.quaternion).add(c); sun.target.position.copy(c);
      const x = (i % 3) * W / 3, y = H / 2 - Math.floor(i / 3) * H / 2;
      r.setViewport(x, y, W / 3, H / 2); r.setScissor(x, y, W / 3, H / 2); r.render(scene, cam);
    });
    return { ms: Math.round(ms), tris: hand.children[0].geometry.index.count / 3 };
  }, threeUrl, pose, side);
  await page.screenshot({ path: `${out}/${pose}${side < 0 ? '_left' : ''}.png` });
  console.log(pose, res);
}
await browser.close();
if (errors.length) { console.log({ errors: errors.slice(0, 6) }); process.exit(1); }
