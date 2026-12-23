/**
 * Finds surfaces that flicker (z-fighting): two faces so close together that the depth buffer can't tell which is in
 * front, so the winner changes from pixel to pixel as the camera moves.
 *
 *   await installFlicker(page, threeUrl);
 *   const n = await page.evaluate((v) => window.__flicker.look(v), { cam: 'world', pos, look, fov });
 *   const found = await page.evaluate(() => window.__flicker.report());
 *
 * How: a view is drawn twice into float textures, first the nearest surface at every pixel (mesh, triangle, exact
 * distance, base colour), then the nearest one that isn't that same face. Where the two are closer than a few steps
 * of the 24-bit depth buffer at that distance (polygon offsets counted, as the card applies them) and look different,
 * they fight. Decals and glass are compared with the solid surface behind them. The real picture is then drawn
 * several times with the camera moved by a fraction of a millimetre: `flip` is how much those pixels change (0 to
 * 255), which is what a player sees.
 *
 * Pairs are named by where they were built when the page was opened with openGame({ trace: true }) (batching.js keeps
 * the calling lines in dev builds), else by material and mesh.
 */
export async function installFlicker(page, threeUrl, opts = {}) {
  await page.evaluate(async ({ threeUrl, opts }) => {
    const THREE = await import(threeUrl);
    const A = window.airblops, { renderer: R } = A.S.three;
    const W = opts.w || 640, H = opts.h || 360, REAL_H = opts.realH || 1440;   // (offsets grow with the slope per pixel: judge it at the size people play at)
    const STEPS = opts.steps || 4;
    const target = () => new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, stencilBuffer: true, generateMipmaps: false });
    const first = target(), second = target(), clear = target(), out = target();
    const VERT = `
      flat out int vId; out float vZ; out vec2 vMapUv; out vec3 vTint;
      #include <common>
      #include <skinning_pars_vertex>
      uniform mat3 uvT;
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 p = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        p = modelViewMatrix * p;
        vZ = -p.z; vId = gl_VertexID;
        vMapUv = (uvT * vec3(uv, 1.0)).xy;
        vTint = vec3(1.0);
        #ifdef USE_COLOR
          vTint = color;
        #endif
        gl_Position = projectionMatrix * p;
      }`;
    const FRAG = `
      flat in int vId; in float vZ; in vec2 vMapUv; in vec3 vTint;
      uniform float id, factor, units, near, cut; uniform vec3 tone; uniform vec4 emit; uniform sampler2D map, prev; uniform bool peel, hasMap; uniform vec2 size; uniform float grow;
      float pack3(vec3 c) { c = floor(clamp(c, 0.0, 1.0) * 255.0 + 0.5); return c.r * 65536.0 + c.g * 256.0 + c.b; }
      void main() {
        vec4 t = hasMap ? texture(map, vMapUv) : vec4(1.0);
        if (t.a < cut) discard;
        if (peel) { vec4 q = texture(prev, gl_FragCoord.xy / size); if (q.x == id && q.y == float(vId)) discard; }
        float stepZ = vZ * vZ / (near * 16777216.0);
        float slope = max(abs(dFdx(vZ)), abs(dFdy(vZ))) * grow;
        vec3 c = t.rgb * tone * vTint + emit.rgb;
        gl_FragColor = vec4(id, float(vId), vZ + factor * slope + units * stepZ, pack3(sqrt(clamp(c, 0.0, 1.0))));
      }`;
    /** The comparison: x = the pair's meshes, y and z = the faces, w = gap in depth steps + 1 (0 = nothing). */
    const cmp = new THREE.ShaderMaterial({
      uniforms: { a: { value: null }, b: { value: null }, near: { value: 0.1 }, steps: { value: STEPS }, far: { value: 1e9 } },
      vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 u; uniform sampler2D a, b; uniform float near, steps, far;
        void main() {
          vec4 p = texture2D(a, u), q = texture2D(b, u);
          gl_FragColor = vec4(0.0);
          if (p.x < 0.5 || q.x < 0.5) return;
          float z = min(p.z, q.z), s = z * z / (near * 16777216.0), gap = abs(p.z - q.z);
          vec3 cp = vec3(floor(p.w / 65536.0), mod(floor(p.w / 256.0), 256.0), mod(p.w, 256.0)), cq = vec3(floor(q.w / 65536.0), mod(floor(q.w / 256.0), 256.0), mod(q.w, 256.0));
          vec3 d = abs(cp - cq);
          if (z < far && gap < max(steps * s, 0.00003) && max(d.r, max(d.g, d.b)) > 6.0) gl_FragColor = vec4(p.x + q.x * 4096.0, p.y, q.y, gap / s + 1.0);
        }`,
      depthTest: false, depthWrite: false
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cmp), quadScene = new THREE.Scene(), quadCam = new THREE.Camera();
    quad.frustumCulled = false; quadScene.add(quad);
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat); white.needsUpdate = true;
    const ids = [null], idOf = new Map(), mats = new Map(), peelU = { value: false }, prevU = { value: null }, nearU = { value: 0.1 }, sizeU = { value: new THREE.Vector2(W, H) }, growU = { value: H / REAL_H };
    /** The stand-in for one material on one mesh. */
    const standIn = (mesh, m) => {
      if (!idOf.has(mesh)) { idOf.set(mesh, ids.length); ids.push(mesh); }
      const key = mesh.uuid + m.uuid;
      if (mats.has(key)) return mats.get(key);
      const map = m.map || null, s = new THREE.ShaderMaterial({
        uniforms: {
          id: { value: idOf.get(mesh) }, factor: { value: m.polygonOffset ? m.polygonOffsetFactor : 0 }, units: { value: m.polygonOffset ? m.polygonOffsetUnits : 0 },
          tone: { value: m.color || new THREE.Color(1, 1, 1) }, emit: { value: new THREE.Vector4(...(m.emissive ? m.emissive.clone().multiplyScalar(m.emissiveIntensity ?? 1).toArray() : [0, 0, 0]), 0) },
          map: { value: map || white }, hasMap: { value: !!map }, uvT: { value: map ? (map.updateMatrix(), map.matrix) : new THREE.Matrix3() }, cut: { value: m.alphaTest || (m.transparent && map ? 0.35 : 0) },
          near: nearU, peel: peelU, prev: prevU, size: sizeU, grow: growU
        },
        vertexShader: VERT, fragmentShader: FRAG, side: m.side, vertexColors: !!m.vertexColors && !!mesh.geometry.attributes.color, skinning: !!mesh.isSkinnedMesh,
        polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits
      });
      mats.set(key, s);
      return s;
    };
    const seeThrough = (m) => m.transparent && !m.depthWrite;
    /** Draw `scene` into `rt` with the stand-ins: 'solid', or 'clear' for only what is drawn over the solid things. */
    const drawIds = (scene, camera, rt, which, prev) => {
      const undo = [], bg = scene.background; scene.background = null;
      peelU.value = !!prev; prevU.value = prev ? prev.texture : null;
      scene.traverseVisible((o) => {
        if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
        const m = o.isMesh && !Array.isArray(o.material) ? o.material : null;
        const skip = !m || !(m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) || !m.visible || m.depthTest === false || (m.opacity <= 0.02 && m.transparent) || (which === 'solid') === seeThrough(m);
        if (skip) { undo.push([o, 'layers', o.layers.mask]); o.layers.mask = 0; return; }
        undo.push([o, 'material', m]); o.material = standIn(o, m);
      });
      R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, camera);
      undo.forEach(([o, k, v]) => { if (k === 'layers') o.layers.mask = v; else o.material = v; });
      scene.background = bg;
    };
    const buf = new Float32Array(W * H * 4), px = new Float32Array(4), found = new Map(), gl = R.getContext();
    const matNames = new Map(Object.entries(A.World.B.mats || {}).map(([k, m]) => [m, k]));
    const short = (s) => s.split('\n').map((l) => l.match(/^(.*?)@.*\/src\/(.*?)(?:\?[^:]*)?:(\d+):\d+$/)).filter((x) => x && !/world\/(batching|builders)\.js/.test(x[2])).slice(0, 3).map((x) => `${x[2]}:${x[3]}`).join(' < ');
    const itemName = (it) => (it.name ??= it.from ? short(it.from) : '');
    /** What a face belongs to: its mesh, material, tint, and the line that built it. */
    const who = (id, v) => {
      const mesh = ids[id], m = mesh.material, items = mesh.userData.items;
      let item = null;
      if (items) { let lo = 0, hi = items.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (items[mid].end > v) hi = mid; else lo = mid + 1; } item = items[lo]; }
      const chain = []; for (let o = mesh; o && o.type !== 'Scene' && chain.length < 4; o = o.parent) if (o.name) chain.push(o.name);
      const col = mesh.geometry.attributes.color, tint = m.vertexColors && col ? new THREE.Color(col.getX(v), col.getY(v), col.getZ(v)) : null;
      const from = item ? itemName(item) : '';
      return { key: from ? from + '|' + m.uuid : mesh.uuid + '|' + m.uuid, from, material: matNames.get(m) || m.name || `${m.type.replace('Mesh', '').replace('Material', '')}#${m.color ? m.color.getHexString() : ''}${m.map ? '+map' : ''}`, mesh: chain.join('<') || mesh.type, tint: tint ? tint.getHexString() : null };
    };
    const camera0 = new THREE.PerspectiveCamera(75, W / H, 0.1, 2400); camera0.rotation.order = 'YXZ';
    const jitterShots = (scene, camera, overlay) => {
      const shots = [], p = camera.position.clone(), w = R.domElement.width, h = R.domElement.height;
      R.setRenderTarget(null); R.setDrawingBufferSize(W, H, 1);
      for (const [dx, dy, dz] of [[0, 0, 0], [0.0004, 0.0002, -0.0003], [-0.0003, 0.0004, 0.0005], [0.0006, -0.0005, 0.0002]]) {
        camera.position.set(p.x + dx * overlay, p.y + dy * overlay, p.z + dz * overlay); camera.updateMatrixWorld();
        R.clear(); R.render(scene, camera);
        const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); shots.push(b);
      }
      camera.position.copy(p); camera.updateMatrixWorld();
      R.setDrawingBufferSize(w, h, 1);
      return shots;
    };
    const compare = (a, b) => {
      cmp.uniforms.a.value = a.texture; cmp.uniforms.b.value = b.texture; cmp.uniforms.near.value = nearU.value;
      R.setRenderTarget(out); R.clear(); R.render(quadScene, quadCam);
      R.readRenderTargetPixels(out, 0, 0, W, H, buf);
    };
    /** Look from one place. v: { name, pos, look | dir, fov, near } in the world, or { scene, camera } as they are. */
    const look = (v) => {
      const scene = v.scene || A.S.three.scene, camera = v.camera || camera0;
      if (!v.camera) {
        camera.fov = v.fov || 80; camera.near = v.near || A.S.three.camera.near; camera.far = v.far || A.S.three.camera.far; camera.updateProjectionMatrix();
        camera.position.set(...v.pos); if (v.look) { const [x, y, z] = v.look; camera.rotation.set(Math.atan2(y - v.pos[1], Math.hypot(x - v.pos[0], z - v.pos[2])), Math.atan2(-(x - v.pos[0]), -(z - v.pos[2])), 0); } else camera.rotation.set(v.pitch || 0, v.yaw || 0, 0);
        camera.updateMatrixWorld();
      }
      nearU.value = camera.near;
      const auto = R.shadowMap.autoUpdate, need = R.shadowMap.needsUpdate; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false;
      let total = 0; const views = [];
      drawIds(scene, camera, first, 'solid', null);
      drawIds(scene, camera, second, 'solid', first);
      drawIds(scene, camera, clear, 'clear', null);
      for (const [b, kind] of [[second, 'solid'], [clear, 'clear']]) {
        compare(first, b);
        const pairs = new Map();
        for (let i = 0, n = W * H; i < n; i++) {
          const k = i * 4; if (buf[k + 3] === 0) continue;
          const solid = i % W < W - 1 && i + W < n && buf[k] === buf[k + 4] && buf[k] === buf[k + W * 4];   // (part of an area, not the line where two things meet)
          if (!solid) continue;
          const key = `${buf[k]},${buf[k + 1]},${buf[k + 2]}`; let e = pairs.get(key);
          if (!e) { e = { px: [], a: buf[k] % 4096, va: buf[k + 1], b: Math.floor(buf[k] / 4096), vb: buf[k + 2], gap: 0 }; pairs.set(key, e); }
          e.px.push(i); e.gap += buf[k + 3] - 1;
        }
        const merged = new Map();
        pairs.forEach((e) => {
          const a = who(e.a, e.va), b2 = who(e.b, e.vb), key = [a.key, b2.key].sort().join(' || ');
          const m = merged.get(key); if (m) { m.px.push(...e.px); m.gap += e.gap; } else merged.set(key, { a, b: b2, px: e.px, gap: e.gap, key, kind });
        });
        merged.forEach((m) => { if (m.px.length >= (opts.minPx || 6)) { total += m.px.length; views.push(m); } });
      }
      if (views.length) {
        const shots = v.noShots ? null : jitterShots(scene, camera, v.jitter || 1);
        for (const m of views) {
          let flip = 0;
          if (shots) for (const i of m.px) { const lo = [255, 255, 255], hi = [0, 0, 0]; for (const s of shots) for (let c = 0; c < 3; c++) { const x = s[i * 4 + c]; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; } flip += Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); }
          flip /= m.px.length;
          const mid = m.px[m.px.length >> 1]; R.readRenderTargetPixels(first, mid % W, Math.floor(mid / W), 1, 1, px);
          const nd = new THREE.Vector3(((mid % W) + 0.5) / W * 2 - 1, (Math.floor(mid / W) + 0.5) / H * 2 - 1, 0.5).unproject(camera).sub(camera.position), fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
          const at = camera.position.clone().addScaledVector(nd, px[2] / nd.dot(fwd));
          let f = found.get(m.key); if (!f) { f = { a: m.a, b: m.b, kind: m.kind, px: 0, views: 0, worst: 0, flip: 0, gap: 0 }; found.set(m.key, f); }
          f.px += m.px.length; f.views++; f.gap += m.gap; f.flip = Math.max(f.flip, Math.round(flip));
          const score = m.px.length * (4 + flip);
          if (score > f.worst) { f.worst = score; f.at = at.toArray().map((x) => +x.toFixed(2)); f.dist = +px[2].toFixed(1); f.from = v.name || [...camera.position.toArray().map((x) => +x.toFixed(2)), +camera.rotation.y.toFixed(2), +camera.rotation.x.toFixed(2)]; f.most = m.px.length; }
        }
      }
      R.setRenderTarget(null); R.shadowMap.autoUpdate = auto; R.shadowMap.needsUpdate = need;
      return total;
    };
    const report = () => [...found.values()].map((f) => ({ ...f, gap: +(f.gap / f.px).toFixed(2), score: Math.round(f.px * (4 + f.flip) / 100) })).sort((p, q) => q.score - p.score);
    window.__flicker = { look, report, reset: () => found.clear(), THREE };
  }, { threeUrl, opts });
}

/** One line per pair, worst first. */
export function printFlicker(list, max = 40) {
  list.slice(0, max).forEach((f, i) => {
    const side = (s) => `${s.material}${s.tint ? ' #' + s.tint : ''}${s.from ? ' [' + s.from + ']' : ' {' + s.mesh + '}'}`;
    console.log(`${String(i + 1).padStart(3)}. score ${f.score}, flip ${f.flip}, ${f.px} px in ${f.views} views, ${f.dist} m away at (${f.at.join(', ')}), gap ${f.gap} steps${f.kind === 'clear' ? ', see-through' : ''}\n       ${side(f.a)}\n       ${side(f.b)}`);
  });
  if (list.length > max) console.log(`… and ${list.length - max} more`);
}
