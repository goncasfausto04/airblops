/* ==========================================================================
 * Effects — pooled visual effects (no per-shot allocations)
 * --------------------------------------------------------------------------
 * API
 *   init(scene), initFirstPerson(vmScene)
 *   tracer(from, to, color, o)            moving bullet streak
 *   impact(point, normal, surface)        sparks / dust / splinters + bullet hole
 *   sparks(point, normal, color, n)       n sparks off a tool at work (no hole, no smoke)
 *   bodyHit(point, dir, head)             hit puff on characters
 *   muzzle(pos, scale, light)             world muzzle flash (bots, other players)
 *   lightFlash(pos, intensity, color)     brief point-light flash (warm unless a colour is given)
 *   ionFlash(pos)                         another player's Zephyr fires: a swirl and light at its muzzle
 *   ionBolt(from, to, o)                  the Zephyr's bolt: a slow glowing dart in a coil, then ionBurst where it lands
 *                                         (o.up: Mk II, o.speed m/s, o.onLand(point) when it gets there)
 *   ionBurst(pos, color)                  a turning swirl of ion light and sparks
 *   explosion(pos, radius)                fireball, smoke, debris, scorch, light, shake
 *   bloaterBurst(pos, shake)              a zombies bloater bursting: gore, bile, a sick cloud and light
 *   flashBurst(pos)                       a flash grenade: white light, sparks and a little smoke (blinding: match.js)
 *   stunBurst(pos)                        a stun grenade: a thump, a low ring of dust (the daze: match.js)
 *   spawnGrenade(pos, vel, owner, fuse, id, kind)   physical grenade ('frag' | 'flash'); explodes via update()'s callback
 *                                         ('sticky' too: a grenade given a step(g, dt) flies its own way, match/sticky.js)
 *                                         (owner 'remote': another player's, which never explodes
 *                                         here: their `boom` removes it with removeGrenade(id))
 *   ejectShell(pos, kind)                 brass in the first-person scene
 *   shatterAlong(a, b), shatterNear(p, r) break windows on a shot's path / in a blast (shards, sound);
 *                                         shatterAlong returns how many broke
 *   shuriken(from, to, o)                 spinning thrown star; o.onStep(a, b) sees each flight step
 *   update(dt, onExplode(pos, owner, id, kind, grenade), onBounce(pos, surface, speed)), clear(), removeGrenade(id)
 *   grenades (live list), shake() / addShake(v)
 * ========================================================================== */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { Sfx } from '../audio/sfx.js';
import { U } from '../core/utils.js';
import { starGeometry } from '../weapons/models/shuriken.js';
import { World } from '../world/index.js';
import { stickyModel } from './sticky-model.js';

let scene = null, vmScene = null;
const tracers = [], bolts = [], swirls = [], bursts = [], scorches = [], puffs = [], fireballs = [], flashes = [], grenades = [], shells = [];
/** Bullet holes: one mesh of HOLES quads (one draw call however many are showing), reused in turn. */
const HOLES = 90;
let holes = null;
let sparkSys = null, debrisSys = null;
let flashLight = null, boomLight = null;
let tIdx = 0, dIdx = 0, pIdx = 0, fIdx = 0, mIdx = 0, swIdx = 0, shIdx = 0, scIdx = 0;
let shake = 0;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 0, 1), _c = new THREE.Color();

function makeParticles(count, size, additive, opacity = 1) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), colr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) pos[i * 3 + 1] = -999;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  const mat = new THREE.PointsMaterial({
    size, map: Assets.fx.soft, vertexColors: true, transparent: true, opacity, depthWrite: false,
    sizeAttenuation: true, toneMapped: !additive
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  return { pts, geo, pos, colr, vel: new Float32Array(count * 3), life: new Float32Array(count), max: new Float32Array(count), base: new Float32Array(count * 3), count, idx: 0, grav: additive ? 14 : 11 };
}

function init(s) {
  scene = s;
  const tracerGeo = new THREE.BoxGeometry(0.022, 0.022, 1);
  tracerGeo.translate(0, 0, -0.5);
  for (let i = 0; i < 40; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, depthWrite: false, fog: false, toneMapped: false });
    const m = new THREE.Mesh(tracerGeo, mat); m.visible = false; m.frustumCulled = false;
    scene.add(m);
    tracers.push({ m, mat, from: new THREE.Vector3(), dir: new THREE.Vector3(), dist: 0, t: 0, speed: 380, len: 4, w: 1, life: 0 });
  }
  const holeMat = new THREE.MeshStandardMaterial({ map: Assets.fx.hole, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  {
    const g = new THREE.BufferGeometry(), idx = [], uv = [];
    for (let i = 0; i < HOLES; i++) {
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(HOLES * 12), 3));   // all collapsed: nothing shows
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(HOLES * 12), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, holeMat); m.frustumCulled = false; m.matrixAutoUpdate = false;
    scene.add(m);
    holes = { m, pos: g.attributes.position, nor: g.attributes.normal };
  }
  const decalGeo = new THREE.PlaneGeometry(1, 1);
  const scorchMat = new THREE.MeshBasicMaterial({ map: Assets.fx.scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(decalGeo, scorchMat); m.visible = false; m.rotation.x = -Math.PI / 2;
    scene.add(m); scorches.push(m);
  }
  for (let i = 0; i < 60; i++) {
    const mat = new THREE.SpriteMaterial({ map: Assets.fx.smoke, transparent: true, depthWrite: false, color: 0xbfbab0, opacity: 0 });
    const sp = new THREE.Sprite(mat); sp.visible = false; scene.add(sp);
    puffs.push({ sp, mat, vel: new THREE.Vector3(), life: 0, max: 1, grow: 1, base: 0.5, alpha: 0.5 });
  }
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.SpriteMaterial({ map: Assets.fx.flash, transparent: true, depthWrite: false, color: 0xffb050, opacity: 0, toneMapped: false });
    const sp = new THREE.Sprite(mat); sp.visible = false; scene.add(sp);
    fireballs.push({ sp, mat, vel: new THREE.Vector3(), life: 0, max: 1, base: 1 });
  }
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.SpriteMaterial({ map: Assets.fx.flash, transparent: true, depthWrite: false, color: 0xffe6b0, toneMapped: false });
    const sp = new THREE.Sprite(mat); sp.visible = false; scene.add(sp);
    flashes.push({ sp, mat, life: 0 });
  }
  // The Zephyr's: its bolts in flight (the most a Twin and Overdrive gun keeps in the air) and its swirls
  const dart = Assets.getGeo('ion_dart', () => new THREE.LatheGeometry([[0, 0], [0.03, 0.05], [0.036, 0.12], [0.022, 0.42], [0, 0.9]].map(([r, y]) => new THREE.Vector2(r, y)), 8).rotateX(Math.PI / 2));
  const coil = Assets.getGeo('ion_coil', () => {
    const pts = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * Math.PI * 6, r = 0.03 + 0.055 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.1)); pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.02 + t * 0.6)); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.009, 4);
  });
  const glowing = (color) => new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false, side: THREE.DoubleSide });
  const white = glowing(0xf4fff4);
  [ION, ION_UP].forEach((c) => {
    ionMats.set(c, [glowing(c), new THREE.SpriteMaterial({ map: Assets.fx.soft, color: c, transparent: true, opacity: 0.55, depthWrite: false, fog: false, toneMapped: false })]);
  });
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group(), wire = new THREE.Mesh(coil, ionMats.get(ION)[0]), halo = new THREE.Sprite(ionMats.get(ION)[1]);
    halo.scale.setScalar(0.42); halo.position.z = 0.12;
    g.name = 'ion_bolt'; g.add(new THREE.Mesh(dart, white), wire, halo); g.visible = false; scene.add(g);
    bolts.push({ g, wire, halo });
  }
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.SpriteMaterial({ map: Assets.fx.ionSwirl[0], transparent: true, depthWrite: false, opacity: 0, toneMapped: false });
    const sp = new THREE.Sprite(mat); sp.visible = false; scene.add(sp);
    swirls.push({ sp, mat, life: 0, max: 1, base: 1, spin: 0 });
  }
  sparkSys = makeParticles(260, 0.07, true);
  debrisSys = makeParticles(200, 0.05, false, 0.95);
  flashLight = new THREE.PointLight(0xffc27a, 0, 9, 2); scene.add(flashLight);
  boomLight = new THREE.PointLight(0xff9a40, 0, 26, 2); scene.add(boomLight);
}

function initFirstPerson(s) {
  vmScene = s;
  const M = Assets.gun;
  const geos = {
    rifle: Assets.cylGeo(0.0048, 0.0048, 0.034, 8), pistol: Assets.cylGeo(0.0052, 0.0052, 0.022, 8),
    shell: Assets.cylGeo(0.0095, 0.0095, 0.058, 10), sniper: Assets.cylGeo(0.0062, 0.0062, 0.05, 8)
  };
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(geos.rifle, M.brass); m.visible = false; vmScene.add(m);
    shells.push({ m, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, geos });
  }
}

function particles(sys, p, n, speed, colorHex, life, spread = 1, up = 0.5, normal = null) {
  const c = _c.setHex(colorHex);
  sys.live = true;
  for (let k = 0; k < n; k++) {
    const i = sys.idx++ % sys.count;
    sys.pos[i * 3] = p.x; sys.pos[i * 3 + 1] = p.y; sys.pos[i * 3 + 2] = p.z;
    let vx = (Math.random() - 0.5) * 2 * spread, vy = Math.random() * up + (Math.random() - 0.3) * spread, vz = (Math.random() - 0.5) * 2 * spread;
    if (normal) { vx += normal.x * 1.2; vy += normal.y * 1.2; vz += normal.z * 1.2; }
    const s = speed * (0.4 + Math.random() * 0.8);
    sys.vel[i * 3] = vx * s; sys.vel[i * 3 + 1] = vy * s; sys.vel[i * 3 + 2] = vz * s;
    sys.base[i * 3] = c.r; sys.base[i * 3 + 1] = c.g; sys.base[i * 3 + 2] = c.b;
    sys.life[i] = sys.max[i] = life * (0.6 + Math.random() * 0.6);
  }
}

function puff(p, o = {}) {
  const P = puffs[pIdx++ % puffs.length];
  P.sp.position.copy(p);
  P.vel.set((Math.random() - 0.5) * (o.spread || 0.4), (o.rise || 0.6) * (0.6 + Math.random() * 0.6), (Math.random() - 0.5) * (o.spread || 0.4));
  if (o.dir) P.vel.addScaledVector(o.dir, o.push || 0.8);
  P.life = P.max = o.life || 0.9;
  P.base = o.size || 0.35; P.grow = o.grow || 1.4; P.alpha = o.alpha ?? 0.55;
  P.mat.color.setHex(o.color || 0xbdb7ac);
  P.mat.rotation = Math.random() * Math.PI * 2;
  P.sp.visible = true;
}

function tracer(from, to, color = 0xffd27a, o = {}) {
  const t = tracers[tIdx++ % tracers.length];
  t.from.copy(from); t.dir.subVectors(to, from); t.dist = t.dir.length();
  if (t.dist < 0.5) return;
  t.dir.multiplyScalar(1 / t.dist);
  t.t = o.offset || 0; t.speed = o.speed || 420; t.len = Math.min(o.len || 5.5, t.dist * 0.6); t.w = o.width || 1;
  t.mat.color.setHex(color); t.mat.opacity = o.opacity || 0.9;
  t.m.quaternion.setFromUnitVectors(_up, t.dir);
  t.m.visible = true; t.life = 1;
}

const _t = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Vector3();
/** A bullet hole at p on a surface facing n: the next quad of the holes mesh, turned at random. */
function decal(p, n, size = 0.09) {
  const i = dIdx++ % HOLES, h = size * (0.8 + Math.random() * 0.4) / 2, a = Math.random() * Math.PI * 2;
  _t.set(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0).cross(n).normalize();
  _b.crossVectors(n, _t);
  _q.copy(_t).multiplyScalar(Math.cos(a)).addScaledVector(_b, Math.sin(a));   // turned tangent
  _b.crossVectors(n, _q);
  _v.copy(p).addScaledVector(n, 0.004);
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, w], k) => {
    _v2.copy(_v).addScaledVector(_q, u * h).addScaledVector(_b, w * h);
    holes.pos.setXYZ(i * 4 + k, _v2.x, _v2.y, _v2.z);
    holes.nor.setXYZ(i * 4 + k, n.x, n.y, n.z);
  });
  holes.pos.needsUpdate = holes.nor.needsUpdate = true;
}

function impact(p, n, surface = 'concrete', o = {}) {
  if (surface === 'metal') {
    particles(sparkSys, p, 7, 4.5, 0xffc060, 0.32, 0.9, 0.8, n);
    puff(p, { size: 0.16, life: 0.45, alpha: 0.35, color: 0x9ca3af, dir: n, push: 0.6 });
  } else if (surface === 'wood') {
    particles(debrisSys, p, 7, 3.2, 0x8a6236, 0.6, 0.8, 0.8, n);
    puff(p, { size: 0.2, life: 0.6, alpha: 0.35, color: 0xa08a6c, dir: n });
  } else if (surface === 'glass') {
    particles(sparkSys, p, 6, 2.5, 0xbfe6ff, 0.45, 0.8, 0.4, n);
  } else if (surface === 'fabric') {
    puff(p, { size: 0.22, life: 0.7, alpha: 0.35, color: 0x9a9aa6, dir: n });
  } else {
    particles(debrisSys, p, 6, 3.0, 0x77736b, 0.55, 0.7, 0.9, n);
    puff(p, { size: 0.24, life: 0.85, alpha: 0.5, color: 0xc2bcb0, dir: n, push: 1.0 });
    if (Math.random() < 0.5) particles(sparkSys, p, 2, 3.5, 0xffd08a, 0.18, 0.6, 0.6, n);
  }
  if (o.decal !== false && surface !== 'glass') decal(p, n, surface === 'metal' ? 0.07 : 0.1);
}

const sparks = (p, n, color, count) => particles(sparkSys, p, count, 2.2, color, 0.4, 0.8, 0.8, n);

function bodyHit(p, dir, head = false) {
  particles(debrisSys, p, head ? 10 : 6, 2.2, 0x8f1111, 0.5, 0.6, 0.5, dir);
  puff(p, { size: head ? 0.32 : 0.22, life: 0.35, alpha: 0.55, color: 0x9b1c1c, dir, push: 1.2, rise: 0.1 });
}

function muzzle(p, scale = 1, lightIt = true) {
  const f = flashes[fIdx++ % flashes.length];
  f.sp.position.copy(p); f.sp.scale.setScalar(0.45 * scale * (0.8 + Math.random() * 0.4));
  f.mat.rotation = Math.random() * Math.PI; f.mat.opacity = 1; f.sp.visible = true; f.life = 0.05;
  if (lightIt) { flashLight.position.copy(p); flashLight.intensity = 2.2 * scale; flashLight.color.setHex(WARM); }
}

const WARM = 0xffc27a;
function lightFlash(p, intensity = 2.0, color = WARM) {
  flashLight.position.copy(p); flashLight.intensity = Math.max(flashLight.intensity, intensity); flashLight.color.setHex(color);
}

/**
 * The Zephyr's bolt: a pale dart in a turning coil of light, slow enough to follow with the eye;
 * it bursts where it lands (update()), and o.onLand(point) runs then (the shooter's damage).
 */
const ION = 0x74ff7c, ION_UP = 0xc59bff, ionMats = new Map(), _back = new THREE.Vector3(0, 0, -1);
function ionBolt(from, to, o = {}) {
  const color = o.up ? ION_UP : ION, speed = o.speed || 60, dir = new THREE.Vector3().subVectors(to, from), dist = dir.length();
  if (dist > 0) dir.divideScalar(dist);
  const v = dist > 0.5 ? bolts.find((b) => !b.g.visible) : null;   // (none free: it still lands)
  if (v) {
    [v.wire.material, v.halo.material] = ionMats.get(color);
    v.g.quaternion.setFromUnitVectors(_back, dir);
    v.g.position.copy(from); v.g.scale.z = 0.05; v.g.visible = true;
  }
  bursts.push({ t: dist / speed, p: to.clone(), color, onLand: o.onLand || null, v, dir, dist, speed });
}

/** One swirl, `size` metres across when it has opened, turning at `spin` radians a second. */
function swirl(p, size, life, spin, color) {
  const s = swirls[swIdx++ % swirls.length];
  s.sp.position.copy(p); s.life = s.max = life; s.base = size; s.spin = spin;
  s.mat.map = Assets.fx.ionSwirl[Number(color === ION_UP)]; s.mat.rotation = Math.random() * 6.28; s.mat.opacity = 1;
  s.sp.scale.setScalar(size * 0.3); s.sp.visible = true;
}

function ionFlash(p) { swirl(p, 0.5, 0.09, -20, ION); lightFlash(p, 2, ION); }

/** Where an ion bolt lands: a small swirl inside a wide one turning the other way, sparks and light. */
function ionBurst(p, color = ION) {
  Sfx.play('ion_burst', { pos: p });
  swirl(p, 2.6, 0.38, -7, color);
  swirl(p, 1.5, 0.24, 11, color);
  particles(sparkSys, p, 22, 6.5, color, 0.55, 1.0, 0.8);
  lightFlash(p, 4, color);
}

function explosion(p, radius = 7) {
  for (let i = 0; i < 9; i++) {
    const F = fireballs[mIdx++ % fireballs.length];
    F.sp.position.copy(p).add(_v.set((Math.random() - 0.5) * 1.2, 0.4 + Math.random() * 1.3, (Math.random() - 0.5) * 1.2));
    F.vel.set((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4);
    F.life = F.max = 0.42 + Math.random() * 0.3; F.base = 2.4 + Math.random() * 1.8;
    F.mat.rotation = Math.random() * 6.28; F.mat.color.setHSL(0.08 + Math.random() * 0.05, 1, i < 3 ? 0.75 : 0.58);
    F.sp.visible = true;
  }
  for (let i = 0; i < 14; i++) {
    _v.set(p.x + (Math.random() - 0.5) * 2.2, p.y + 0.3 + Math.random() * 1.6, p.z + (Math.random() - 0.5) * 2.2);
    puff(_v, { size: 2.0 + Math.random() * 1.2, grow: 2.2, life: 2.8 + Math.random() * 1.8, alpha: 0.85, color: i < 6 ? 0x2a2622 : 0x5f5852, rise: 1.8, spread: 2.2 });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    _v.set(p.x + Math.cos(a) * 0.6, p.y + 0.15, p.z + Math.sin(a) * 0.6);
    puff(_v, { size: 0.8, grow: 3.2, life: 1.4, alpha: 0.55, color: 0x9b9283, rise: 0.3, dir: _v2.set(Math.cos(a), 0.05, Math.sin(a)), push: 7 });
  }
  particles(sparkSys, p, 46, 11, 0xffb347, 0.9, 1.0, 1.3);
  particles(debrisSys, p, 36, 8, 0x3b3631, 1.1, 1.0, 1.4);
  boomLight.position.copy(p).y += 1.0; boomLight.intensity = 9; boomLight.color.setHex(0xff9a40);
  const sc = scorches[scIdx++ % scorches.length];
  sc.position.set(p.x, 0.02, p.z); sc.scale.setScalar(radius * 0.55); sc.visible = p.y < 0.6;
  shake = Math.max(shake, 1.0);
}

/** A bloater bursting (zombies): gore and bile thrown out, a flash of sick light, a yellow-green cloud that hangs. */
function flashBurst(p) {
  for (let i = 0; i < 2; i++) {
    const F = fireballs[mIdx++ % fireballs.length];
    F.sp.position.copy(p).y += 0.15;
    F.vel.set(0, 0, 0);
    F.life = F.max = 0.16 + i * 0.1; F.base = 4.2 - i * 2;
    F.mat.rotation = Math.random() * 6.28; F.mat.color.setHex(0xf4f8ff);
    F.sp.visible = true;
  }
  for (let i = 0; i < 7; i++) {
    _v.set(p.x + (Math.random() - 0.5) * 0.5, p.y + 0.1 + Math.random() * 0.4, p.z + (Math.random() - 0.5) * 0.5);
    puff(_v, { size: 0.6 + Math.random() * 0.4, grow: 2, life: 1.2 + Math.random() * 0.8, alpha: 0.42, color: 0xdfe2e4, rise: 0.6, spread: 1.2 });
  }
  particles(sparkSys, p, 30, 8, 0xf2f6ff, 0.45, 1.0, 0.9);
  boomLight.position.copy(p).y += 0.6; boomLight.intensity = 12; boomLight.color.setHex(0xeaf2ff);
}

/** A stun grenade: a thump more than a blast. A low ring of dust runs out over the floor, a few embers, hardly any light. */
function stunBurst(p) {
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.random() * 0.2;
    _v2.set(Math.cos(a), 0.04, Math.sin(a));
    _v.copy(p).addScaledVector(_v2, 0.35).y += 0.12;
    puff(_v, { size: 0.75 + Math.random() * 0.3, grow: 3, life: 0.8 + Math.random() * 0.35, alpha: 0.8, color: i % 3 ? 0xb9b4a8 : 0x8fa3ad, rise: 0.15, spread: 0.3, dir: _v2, push: 6.5 + Math.random() * 1.5 });
  }
  for (let i = 0; i < 5; i++) {
    _v.set(p.x + (Math.random() - 0.5) * 0.4, p.y + 0.2 + Math.random() * 0.3, p.z + (Math.random() - 0.5) * 0.4);
    puff(_v, { size: 0.7, grow: 1.8, life: 1.3 + Math.random() * 0.5, alpha: 0.45, color: 0x7f868a, rise: 0.8, spread: 0.6 });
  }
  particles(sparkSys, p, 22, 6, 0xffc46a, 0.5, 0.8, 1.1);
  boomLight.position.copy(p).y += 0.6; boomLight.intensity = 3.5; boomLight.color.setHex(0xffd9a0);
}

function bloaterBurst(p, shakeAmount = 0) {
  // a wet splat, not fire: thick bile and blood thrown out fast, then a sick cloud hanging after
  for (let i = 0; i < 10; i++) {
    _v2.set(Math.random() - 0.5, Math.random() * 0.6 - 0.15, Math.random() - 0.5).normalize();
    _v.copy(p).addScaledVector(_v2, 0.3);
    puff(_v, { size: 0.7 + Math.random() * 0.5, grow: 3.2, life: 0.45 + Math.random() * 0.3, alpha: 0.92, color: i % 3 ? 0x8a9e1f : 0x7a1410, rise: 0.2, spread: 0.6, dir: _v2, push: 5 + Math.random() * 3 });
  }
  particles(debrisSys, p, 50, 6.5, 0x5e0a08, 1.1, 1.2, 1.0);   // gore
  particles(debrisSys, p, 34, 5.5, 0x9cbf24, 0.9, 1.0, 0.8);   // bile
  for (let i = 0; i < 9; i++) {
    _v.set(p.x + (Math.random() - 0.5) * 1.6, p.y - 0.3 + Math.random() * 1.0, p.z + (Math.random() - 0.5) * 1.6);
    puff(_v, { size: 1.1 + Math.random() * 0.7, grow: 2.4, life: 2.4 + Math.random() * 1.4, alpha: 0.5, color: i < 3 ? 0x6e1512 : 0x8a9a35, rise: 0.35, spread: 1.4 });
  }
  lightFlash(p, 3, 0xb8f040);
  shake = Math.max(shake, shakeAmount);
}

// ---------- Breakable glass ----------
function shatter(p) {
  const c = _v2.set(p.cx, p.cy, p.cz);
  for (let k = 0; k < 6; k++) {
    _v.set(p.cx + (Math.random() * 2 - 1) * p.hx, p.cy + (Math.random() * 2 - 1) * p.hy, p.cz + (Math.random() * 2 - 1) * p.hz);
    particles(debrisSys, _v, 6, 1.4, 0xd5ecf5, 1.3, 0.6, 0.2);
  }
  particles(sparkSys, c, 12, 2.4, 0xe4f6ff, 0.5, 0.9, 0.5);
  Sfx.play('glass', { pos: c.clone() });
}
function shatterAlong(a, b) { const broken = World.glassAlong(a, b); broken.forEach(shatter); return broken.length; }
function shatterNear(p, r) { World.glassNear(p, r).forEach(shatter); }

// ---------- Shurikens ----------
const stars = [];
let starIdx = 0;
/**
 * Throw a star from `from` with velocity `vel`. Each frame onStep(a, b) gets the step's segment
 * and returns null to keep flying, { point, normal } to stick into a surface, or { point, body: true }
 * when it hit someone (the star disappears).
 */
function shuriken(from, vel, onStep) {
  if (!stars.length) {
    const geo = starGeometry(0.07);
    for (let i = 0; i < 24; i++) {
      const pivot = new THREE.Group(), m = new THREE.Mesh(geo, Assets.gun.blade);
      pivot.add(m); pivot.visible = false; scene.add(pivot);
      stars.push({ pivot, m, vel: new THREE.Vector3(), prev: new THREE.Vector3(), life: 0, stuck: 0, onStep: null });
    }
  }
  const s = stars[starIdx++ % stars.length];
  s.pivot.position.copy(from); s.vel.copy(vel);
  s.life = 2.5; s.stuck = 0; s.onStep = onStep;
  s.pivot.rotation.set(0, Math.atan2(-vel.x, -vel.z), 0.3);   // flat, slightly banked
  s.m.rotation.set(-Math.PI / 2, 0, 0);
  s.pivot.visible = true;
}
function updateStars(dt) {
  for (const s of stars) {
    if (!s.pivot.visible) continue;
    if (s.stuck > 0) { s.stuck -= dt; if (s.stuck <= 0) s.pivot.visible = false; continue; }
    s.life -= dt;
    if (s.life <= 0) { s.pivot.visible = false; continue; }
    s.prev.copy(s.pivot.position);
    s.vel.y -= 2.5 * dt;
    s.pivot.position.addScaledVector(s.vel, dt);
    s.m.rotation.z -= 38 * dt;
    const r = s.onStep ? s.onStep(s.prev, s.pivot.position) : null;
    if (!r) continue;
    if (r.body) { s.pivot.visible = false; continue; }
    s.pivot.position.copy(r.point);
    if (r.normal) s.pivot.position.addScaledVector(r.normal, -0.02);   // edge buried in the surface
    s.stuck = 8;
  }
}

// ---------- Grenades ----------
let nadeProto = null, flashProto = null;
function nadeModel() {
  if (!nadeProto) {
    const g = new THREE.Group();
    const M = Assets.gun;
    const body = new THREE.Mesh(Assets.sphGeo(0.048, 14, 10), M.odGreen); body.scale.set(1, 1.25, 1); g.add(body);
    const top = new THREE.Mesh(Assets.cylGeo(0.016, 0.02, 0.028, 10), M.steel); top.position.y = 0.065; g.add(top);
    const spoon = new THREE.Mesh(Assets.boxGeo(0.012, 0.075, 0.005), M.steel); spoon.position.set(0, 0.035, 0.048); spoon.rotation.x = -0.25; g.add(spoon);
    const band = new THREE.Mesh(Assets.cylGeo(0.049, 0.049, 0.012, 14), M.steelDark); g.add(band);
    nadeProto = Assets.bakeGroup(g, true);
  }
  return nadeProto.clone();
}
/** The flash grenade: a slim steel tube full of holes between two six-sided caps, nothing like the round frag. */
function flashModel() {
  if (!flashProto) {
    const g = new THREE.Group();
    const M = Assets.gun;
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    add(Assets.cylGeo(0.027, 0.027, 0.1, 14), M.steel, 0, 0, 0);
    [-0.056, 0.056].forEach((y) => add(Assets.cylGeo(0.036, 0.036, 0.02, 6), M.steelDark, 0, y, 0));
    for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
      const a = (i + (row % 2) / 2) / 6 * Math.PI * 2;
      add(Assets.boxGeo(0.011, 0.016, 0.004), M.polymer, Math.sin(a) * 0.027, (row - 1) * 0.027, Math.cos(a) * 0.027).rotation.y = a;
    }
    add(Assets.cylGeo(0.013, 0.016, 0.026, 10), M.steel, 0, 0.078, 0);
    add(Assets.boxGeo(0.012, 0.085, 0.005), M.steel, 0, 0.048, 0.043).rotation.x = -0.14;
    flashProto = Assets.bakeGroup(g, true);
  }
  return flashProto.clone();
}
/** The stun grenade: a fat dark canister with three raised bands, a brass one in the middle, and a domed base. */
let stunProto = null;
function stunModel() {
  if (!stunProto) {
    const g = new THREE.Group();
    const M = Assets.gun;
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    add(Assets.cylGeo(0.04, 0.04, 0.086, 18), M.polymer, 0, 0, 0);
    add(Assets.sphGeo(0.04, 18, 10), M.polymer, 0, -0.043, 0).scale.y = 0.4;
    [-0.029, 0.029].forEach((y) => add(Assets.cylGeo(0.0445, 0.0445, 0.013, 18), M.steelDark, 0, y, 0));
    add(Assets.cylGeo(0.0435, 0.0435, 0.017, 18), M.brass, 0, 0, 0);
    add(Assets.cylGeo(0.024, 0.036, 0.014, 18), M.steelDark, 0, 0.05, 0);
    add(Assets.cylGeo(0.013, 0.015, 0.024, 10), M.steel, 0, 0.069, 0);
    add(Assets.boxGeo(0.014, 0.008, 0.052), M.steel, 0, 0.083, 0.021);
    add(Assets.boxGeo(0.014, 0.075, 0.005), M.steel, 0, 0.049, 0.05).rotation.x = -0.06;
    stunProto = Assets.bakeGroup(g, true);
  }
  return stunProto.clone();
}
function spawnGrenade(pos, vel, owner, fuse = 2.2, id = null, kind = 'frag') {
  const mesh = kind === 'flash' ? flashModel() : kind === 'stun' ? stunModel() : kind === 'sticky' ? stickyModel() : nadeModel();
  mesh.position.copy(pos);
  scene.add(mesh);
  const g = { mesh, vel: vel.clone(), fuse, owner, id, kind, spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8), contact: { speed: 0, surface: null } };
  grenades.push(g);
  return g;
}

/** Take a grenade out of the world (another player's, which just exploded on their side). */
function removeGrenade(id) {
  const i = grenades.findIndex((g) => g.id === id);
  if (i < 0) return;
  scene.remove(grenades[i].mesh);
  grenades.splice(i, 1);
}

/** Seconds a remote grenade may outlive its fuse while its `boom` is on the way (the thrower may have left). */
const REMOTE_GRACE = 2.5;

// ---------- Viewmodel shells ----------
function ejectShell(pos, kind = 'rifle') {
  if (!vmScene) return;
  const s = shells[shIdx++ % shells.length];
  s.m.geometry = s.geos[kind] || s.geos.rifle;
  s.m.material = kind === 'shell' ? Assets.gun.shellRed : Assets.gun.brass;
  s.m.position.copy(pos);
  s.m.rotation.set(Math.random(), Math.random(), Math.PI / 2);
  s.vel.set(1.1 + Math.random() * 0.7, 0.9 + Math.random() * 0.6, 0.25 + Math.random() * 0.3);
  if (kind === 'shell') s.vel.set(0.9 + Math.random() * 0.3, 0.5 + Math.random() * 0.3, 0.05);
  s.spin.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30);
  s.life = 0.7; s.m.visible = true;
}

function updateParticles(sys, dt, fade) {
  const { pos, vel, life, max, colr, base, count } = sys;
  if (!sys.live) return false;   // nothing alive since the last upload: skip the loop and the buffer upload
  let any = false;
  for (let i = 0; i < count; i++) {
    if (life[i] <= 0) continue;
    life[i] -= dt;
    if (life[i] <= 0) { pos[i * 3 + 1] = -999; continue; }
    any = true;
    vel[i * 3 + 1] -= sys.grav * dt;
    pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
    if (pos[i * 3 + 1] < 0.02) { pos[i * 3 + 1] = 0.02; vel[i * 3 + 1] *= -0.3; vel[i * 3] *= 0.6; vel[i * 3 + 2] *= 0.6; }
    const k = fade ? Math.min(1, life[i] / max[i] * 1.5) : 1;
    colr[i * 3] = base[i * 3] * k; colr[i * 3 + 1] = base[i * 3 + 1] * k; colr[i * 3 + 2] = base[i * 3 + 2] * k;
  }
  sys.geo.attributes.position.needsUpdate = true;
  sys.geo.attributes.color.needsUpdate = true;
  sys.live = any;   // this frame's upload parked the last ones out of sight; particles() wakes it again
  return any;
}

function update(dt, onExplode, onBounce) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    if ((b.t -= dt) > 0) {
      if (b.v) {   // its tail grows out of the muzzle
        const gone = b.dist - b.t * b.speed;
        b.v.g.position.copy(b.p).addScaledVector(b.dir, gone - b.dist);
        b.v.g.scale.z = U.clamp(gone / 0.9, 0.05, 1);
        b.v.wire.rotation.z -= dt * 26;
      }
      continue;
    }
    if (b.v) b.v.g.visible = false;
    bursts.splice(i, 1);
    ionBurst(_v2.copy(b.p).addScaledVector(b.dir, -0.4).setY(Math.max(b.p.y - b.dir.y * 0.4, b.p.y + 0.3)), b.color);   // off the surface, or half of it is buried
    b.onLand?.(b.p);
  }
  for (const t of tracers) {
    if (!t.m.visible) continue;
    t.t += t.speed * dt;
    const head = Math.min(t.t, t.dist);
    const tail = Math.max(0, t.t - t.len);
    if (tail >= t.dist) { t.m.visible = false; continue; }
    t.m.position.copy(t.from).addScaledVector(t.dir, head);
    t.m.scale.set(t.w, t.w, Math.max(0.05, head - tail));
  }
  updateParticles(sparkSys, dt, true);
  updateParticles(debrisSys, dt, false);
  for (const P of puffs) {
    if (!P.sp.visible) continue;
    P.life -= dt;
    if (P.life <= 0) { P.sp.visible = false; continue; }
    const k = 1 - P.life / P.max;
    P.sp.position.addScaledVector(P.vel, dt);
    P.vel.multiplyScalar(1 - dt * 1.6);
    P.sp.scale.setScalar(P.base * (1 + k * P.grow));
    P.mat.opacity = P.alpha * (k < 0.12 ? k / 0.12 : (1 - k));
  }
  for (const F of fireballs) {
    if (!F.sp.visible) continue;
    F.life -= dt;
    if (F.life <= 0) { F.sp.visible = false; continue; }
    const k = 1 - F.life / F.max;
    F.sp.position.addScaledVector(F.vel, dt);
    F.sp.scale.setScalar(F.base * (0.6 + k * 1.2));
    F.mat.opacity = 1 - k * k;
  }
  for (const s of swirls) {
    if (!s.sp.visible) continue;
    s.life -= dt;
    if (s.life <= 0) { s.sp.visible = false; continue; }
    const k = 1 - s.life / s.max;
    s.sp.scale.setScalar(s.base * (0.3 + 0.7 * (1 - (1 - k) ** 3)));
    s.mat.rotation += s.spin * dt; s.mat.opacity = 1 - k * k;
  }
  for (const f of flashes) {
    if (!f.sp.visible) continue;
    f.life -= dt;
    if (f.life <= 0) f.sp.visible = false;
  }
  flashLight.intensity = Math.max(0, flashLight.intensity - dt * 60);
  boomLight.intensity = Math.max(0, boomLight.intensity - dt * 22);
  shake = Math.max(0, shake - dt * 2.2);
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i];
    g.fuse -= dt;
    g.contact.speed = 0;
    if (g.step) g.step(g, dt);
    const sub = g.step ? 0 : 3;
    for (let k = 0; k < sub; k++) {
      const h = dt / sub;
      g.vel.y -= 16 * h;
      g.mesh.position.addScaledVector(g.vel, h);
      World.collideSphere(g.mesh.position, 0.07, g.vel, 0.38, g.contact);
    }
    if (g.contact.speed > 2.2) onBounce?.(g.mesh.position, g.contact.surface, g.contact.speed);
    if (!g.step && g.mesh.position.y <= 0.08) { g.vel.x *= 1 - dt * 3; g.vel.z *= 1 - dt * 3; }
    if (!g.step) {
      g.mesh.rotation.x += g.spin.x * dt * Math.min(1, g.vel.length() / 4);
      g.mesh.rotation.z += g.spin.z * dt * Math.min(1, g.vel.length() / 4);
    }
    if (g.owner === 'remote') {
      if (g.fuse < -REMOTE_GRACE) { scene.remove(g.mesh); grenades.splice(i, 1); }
    } else if (g.fuse <= 0) {
      const pos = g.mesh.position.clone();
      scene.remove(g.mesh);
      grenades.splice(i, 1);
      onExplode(pos, g.owner, g.id, g.kind, g);
    }
  }
  updateStars(dt);
  for (const s of shells) {
    if (!s.m.visible) continue;
    s.life -= dt;
    if (s.life <= 0) { s.m.visible = false; continue; }
    s.vel.y -= 9.8 * dt;
    s.m.position.addScaledVector(s.vel, dt);
    s.m.rotation.x += s.spin.x * dt; s.m.rotation.y += s.spin.y * dt; s.m.rotation.z += s.spin.z * dt;
  }
}

function clear() {
  tracers.forEach(t => { t.m.visible = false; });
  bursts.length = 0;
  bolts.forEach(b => { b.g.visible = false; });
  swirls.forEach(s => { s.sp.visible = false; });
  holes.pos.array.fill(0); holes.pos.needsUpdate = true;
  scorches.forEach(d => { d.visible = false; });
  puffs.forEach(p => { p.sp.visible = false; p.life = 0; });
  fireballs.forEach(f => { f.sp.visible = false; });
  grenades.forEach(g => scene.remove(g.mesh)); grenades.length = 0;
  [sparkSys, debrisSys].forEach(sys => { sys.life.fill(0); for (let i = 0; i < sys.count; i++) sys.pos[i * 3 + 1] = -999; sys.geo.attributes.position.needsUpdate = true; });
  shells.forEach(s => { s.m.visible = false; });
  stars.forEach(s => { s.pivot.visible = false; });
}

export const Effects = {
  init, initFirstPerson, tracer, impact, sparks, bodyHit, muzzle, lightFlash, ionFlash, ionBolt, ionBurst, explosion, flashBurst, stunBurst, bloaterBurst, spawnGrenade, removeGrenade, ejectShell, update, clear,
  shatterAlong, shatterNear, shuriken,
  grenades, shake: () => shake, addShake: (v) => { shake = Math.max(shake, v); }
};
