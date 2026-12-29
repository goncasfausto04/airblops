/**
 * Lisbon outside the station at night (zombies): the power is out, so the city is black shapes against the glow of
 * fires, with a lit window here and there and the red lights on top of the twin towers. By day none of it is drawn.
 *
 * Two meshes (two draw calls), unlit and out of the night's haze, which would swallow anything past 60 m. They light
 * nothing round them and are the same on every graphics preset. The buildings still hide what is behind them.
 *
 * API: night(B) -> { mood(name), update(dt) }
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { box, each, landAt, STOREY } from './city-kit.js';
import { BLOCKS } from './city-data.js';
import { STREET } from './layout.js';

const H = Assets.hash;
/** Kinds of building with windows on plain walls (city-data.js), how far out they get lights, and the share that is lit. */
const HOMES = [0, 1, 2, 10, 15, 16], REACH = 480, LIT = 0.08;
const LAMPS = [0xffb765, 0xffc98a, 0xff9d4a, 0xffd9a8, 0xbfd4ff];

/** Fires: [x, z, height over the street, radius of the glow, how strong]: far ones light the sky behind the roofs. */
const FIRES = [
  [40, -430, 34, 150, 0.34], [-340, -300, 40, 170, 0.4], [420, -210, 30, 150, 0.36], [-230, 430, 40, 160, 0.34], [330, 330, 34, 150, 0.3],
  [-135, -66, 27, 15, 0.9], [130, -66, 13, 12, 0.8], [-161, 111, 54, 13, 0.7], [157, 206, 21, 13, 0.8]
];
const FIRE = 0xff6a1e, CORE = 0xffc070, BEACON = 0xff2010;

/** Squares gathered into one geometry with a colour each: middle, half its width along (ux, uz), half its height. */
function squares() {
  const pos = [], uv = [], color = [], index = [];
  return {
    add([x, y, z], [ux, uz], w, h, c, k) {
      const i = pos.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x + ux * a * w, y + b * h, z + uz * a * w); uv.push((a + 1) / 2, (b + 1) / 2); color.push(c.r * k, c.g * k, c.b * k); }
      index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    },
    mesh(B, material) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.setIndex(index);
      const m = new THREE.Mesh(g, material);
      m.matrixAutoUpdate = false; m.frustumCulled = false; m.userData.noLight = true; m.visible = false;
      B.mesh(m); return m;
    }
  };
}

/** Lit windows just off the walls that look at the station: few, and more of them in some buildings than in others. */
function windows(B) {
  const s = squares();
  each(BLOCKS, 3, ([kind, foot, top], p) => {
    const [x0, x1, z0, z1] = box(p), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    if (!HOMES.includes(kind) || top < 6 || Math.hypot(mx, mz) > REACH) return;
    const ground = STREET + landAt(p[0], p[1]), share = Math.min(0.1, LIT * 3 * H(mx, mz, 61) ** 2), n = p.length / 2;
    let turn = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; turn += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, [a, b] = turn > 0 ? [j, i] : [i, j], [ax, az, bx, bz] = [p[a * 2], p[a * 2 + 1], p[b * 2], p[b * 2 + 1]];
      const L = Math.hypot(bx - ax, bz - az), [ux, uz] = [(bx - ax) / L, (bz - az) / L], [ox, oz] = [-uz, ux];   // (out of the wall)
      if (L < 4 || ox * ax + oz * az > 0) continue;
      // Storeys are counted down from the top, as on the painted walls
      for (let y = ground + top - STOREY * 0.55, f = 0; y > ground + foot + 3; y -= STOREY, f++) for (let u = 1.9, k = 0; u < L - 1.5; u += 3.2, k++) {
        const r = (q) => H(ax + k * 1.7, az + f * 2.3, 62 + q);
        if (r(0) > share) continue;
        const x = ax + ux * u + ox * 0.3, z = az + uz * u + oz * 0.3, far = Math.max(1, Math.hypot(x, z) / 230);   // (far ones bigger and dimmer, or they would flicker as you move)
        s.add([x, y, z], [ux, uz], (0.5 + r(1) * 0.4) * far, 0.62 * far, new THREE.Color(LAMPS[Math.floor(r(2) * r(3) * LAMPS.length)]), (0.35 + r(4) * 0.65) / far);
      }
    }
  });
  return s.mesh(B, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
}

/** The fires' glow and the towers' red lights: soft round sheets that face the station. */
function glows(B) {
  const s = squares(), fire = new THREE.Color(FIRE), core = new THREE.Color(CORE), red = new THREE.Color(BEACON);
  const put = (x, y, z, w, h, c, k) => { const d = Math.hypot(x, z); s.add([x, y, z], [-z / d, x / d], w, h, c, k); };
  for (const [x, z, up, r, k] of FIRES) {
    const y = STREET + landAt(x, z) + up;
    put(x, y, z, r, r * 0.62, fire, k);
    if (r < 50) put(x * 0.995, y - r * 0.12, z * 0.995, r * 0.3, r * 0.26, core, k);
  }
  const fires = FIRES.length + FIRES.filter((f) => f[3] < 50).length;
  each(BLOCKS, 3, ([kind, , top], p) => { if (kind === 4) { const [x0, x1, z0, z1] = box(p); put((x0 + x1) / 2, STREET + landAt(p[0], p[1]) + top + 2, (z0 + z1) / 2, 3.4, 3.4, red, 1); } });
  const map = Assets.canvasTex(128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    for (const [at, v] of [[0, 255], [0.15, 190], [0.35, 96], [0.6, 34], [0.82, 8], [1, 0]]) g.addColorStop(at, `rgb(${v},${v},${v})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  });
  const mesh = s.mesh(B, new THREE.MeshBasicMaterial({ map, vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  mesh.renderOrder = -1;   // (behind the roof's glass)
  return { mesh, fires };
}

export function night(B) {
  const lit = windows(B), { mesh, fires } = glows(B), color = mesh.geometry.attributes.color, still = color.array.slice();
  let t = 0;
  return {
    mood(name) { lit.visible = mesh.visible = name === 'night'; },
    /** The fires waver, each in its own time; the towers' lights stay still. */
    update(dt) {
      if (!mesh.visible) return;
      t += dt;
      for (let i = 0; i < fires; i++) {
        const k = 0.86 + 0.09 * Math.sin(t * 2.3 + i * 1.9) + 0.07 * Math.sin(t * 5.7 + i * 4.1) + 0.04 * Math.sin(t * 11.3 + i);
        for (let c = i * 12; c < i * 12 + 12; c++) color.array[c] = still[c] * k;
      }
      color.needsUpdate = true;
    }
  };
}
