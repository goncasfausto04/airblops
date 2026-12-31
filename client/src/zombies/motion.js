/**
 * How zombies move: walks, idling, swings, hit reactions, stumbles and falls. All of it is looks only: where a zombie
 * is, how fast it goes and when its swipe lands are horde.js's.
 *
 *   newStyle(rand, tier) -> { gait, side, ... }   how one zombie moves for its whole life (part of its look)
 *   cadence(z, dt)      moves the walk on by dt, by the length of its stride, so the feet stay where they land
 *   step(z, dt)         springs and timers; call once a frame, alive or dead
 *   react(z, { from, zone, power })   it was hit: from is where the shot came from (a Vector3; none: the front), power
 *                       the share of its health it cost; a heavy one makes it stumble
 *   lastHit(z)          seconds since the last reaction
 *   pose(z, rig)        poses the rig (shape.js's buildRig) in the zombie's own space, at scale 1
 *
 * A pose is a flat list of numbers (the channels in C), so any two can be mixed: a fall runs from the pose the zombie
 * died in through one or two others (FALLS) to one lying down, and what is lowest always rests on the ground.
 * Signs: arms and thighs swing forward with +x, knees bend with -x, the body leans forward with -x.
 */
import { ANKLE, HIP, SHIN, THIGH } from './shape.js';

const TAU = Math.PI * 2;
const NAMES = ['px', 'py', 'pz', 'prx', 'pry', 'prz', 'spx', 'spy', 'spz', 'chx', 'chy', 'chz', 'hdx', 'hdy', 'hdz', 'jaw',
  'lax', 'lay', 'laz', 'lex', 'lhx', 'rax', 'ray', 'raz', 'rex', 'rhx', 'llx', 'llz', 'lkx', 'lfx', 'rlx', 'rlz', 'rkx', 'rfx'];
const C = Object.fromEntries(NAMES.map((n, i) => [n, i])), N = NAMES.length, LIMBS = C.lax;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
/** A number from 0 to 1 that only depends on n: the same on every client. */
const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/**
 * By tier: v the speed the stride is for, stride (metres a full cycle covers), duty (share of it a foot is down), lift
 * (how high the feet come), low (how far the hips sink), lean, wide (how far apart the feet go), sway.
 */
const GAITS = [
  { v: 1.3, stride: 1.05, duty: 0.62, lift: 0.06, low: 0.035, lean: 0.14, wide: 0.015, sway: 0.09 },
  { v: 3.0, stride: 1.95, duty: 0.4, lift: 0.17, low: 0.07, lean: 0.34, wide: 0, sway: 0.06 },
  { v: 4.6, stride: 2.6, duty: 0.31, lift: 0.26, low: 0.09, lean: 0.5, wide: 0, sway: 0.05 },
  { v: 0.95, stride: 0.86, duty: 0.66, lift: 0.05, low: 0.03, lean: -0.04, wide: 0.055, sway: 0.13 }
];
/** Walkers: reaching, limping, hunched with hanging arms, one dead arm, lurching. Runners: flailing, hunched. Sprinters: pumping, arms trailing, claws out. */
const STYLES = [5, 2, 3, 1];

export function newStyle(rand, tier) {
  return { gait: Math.floor(rand() * STYLES[tier]), side: rand() < 0.5 ? -1 : 1, beat: 0.86 + rand() * 0.28, odd: rand(), droop: rand() };
}

const strideOf = (z) => {
  const g = GAITS[z.anim.tier] || GAITS[0], v = z.anim.speed;
  return g.stride * (0.45 + 0.55 * Math.min(1, v / g.v)) * z.look.scale * z.look.style.beat;
};
export function cadence(z, dt) {
  const v = z.anim.speed;
  z.anim.phase += dt * (v * TAU / strideOf(z) + 1.1 * (1 - ss(0.1, 0.5, v)));
}

const state = (z) => z.anim.m || (z.anim.m = {
  pitch: 0, roll: 0, twist: 0, nod: 0, tip: 0, vPitch: 0, vRoll: 0, vTwist: 0, vNod: 0, vTip: 0,
  dipL: 0, dipR: 0, stumble: 0, sx: 0, sz: 1, since: 9, hx: 0, hz: 1, power: 0, zone: 'body', hits: 0,
  swings: 0, swing: 0, was: -1, pose: new Float32Array(N), from: null, fall: null, side: 1
});
export const lastHit = (z) => z.anim.m?.since ?? 9;

const SPRINGS = [['pitch', 'vPitch', 130, 13], ['roll', 'vRoll', 130, 13], ['twist', 'vTwist', 110, 12], ['nod', 'vNod', 190, 13], ['tip', 'vTip', 190, 13]];
const STUMBLE = 0.75;
export function step(z, dt) {
  const a = z.anim, m = state(z), n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
  m.since += dt;
  for (let i = 0; i < n; i++) for (const [x, v, k, c] of SPRINGS) { m[v] += (-k * m[x] - c * m[v]) * h; m[x] += m[v] * h; }
  m.dipL = Math.max(0, m.dipL - dt * 2.6); m.dipR = Math.max(0, m.dipR - dt * 2.6);
  m.stumble = Math.max(0, m.stumble - dt / STUMBLE);
  if (a.attack >= 0 && m.was < 0) m.swing = Math.floor(hash((z.id || 0) * 3.3 + ++m.swings) * 4);   // each swing one of four
  m.was = a.attack;
  if (z.dead) a.fall += dt;
}

export function react(z, { from = null, zone = 'body', power = 0.1 } = {}) {
  const m = state(z), heavy = clamp(power * 2.2, 0.5, 1) * (z.anim.tier === 3 ? 0.55 : 1);
  let x = 0, zz = 1;
  if (from) {                                   // which way it is pushed, in its own space (+z is backwards)
    const dx = z.pos.x - from.x, dz = z.pos.z - from.z, d = Math.hypot(dx, dz), s = Math.sin(z.yaw), c = Math.cos(z.yaw);
    if (d > 0.05) { x = (dx * c - dz * s) / d; zz = (dx * s + dz * c) / d; }
  }
  const r = hash((z.id || 0) + ++m.hits * 7.7) * 2 - 1;
  Object.assign(m, { hx: x, hz: zz, power, zone, since: 0 });
  if (zone === 'head') { m.vNod += zz * 17 * heavy + 2; m.vTip -= x * 14 * heavy - r * 4; m.vPitch += zz * 5 * heavy; }
  else if (zone === 'limb') { if (r > 0) m.dipL = 1; else m.dipR = 1; m.vPitch -= 4 * heavy; m.vRoll += r * 3; }
  else { m.vPitch += zz * 10 * heavy; m.vRoll -= x * 9 * heavy; m.vTwist += r * 11 * heavy; m.vNod -= zz * 4 * heavy; }
  // (springs hit by a whole magazine must not wind up)
  for (const v of ['vPitch', 'vRoll', 'vTwist']) m[v] = clamp(m[v], -8, 8);
  for (const v of ['vNod', 'vTip']) m[v] = clamp(m[v], -13, 13);
  if (power > 0.28 && z.anim.tier !== 3 && !z.anim.climb && m.stumble < 0.2) { m.stumble = 1; m.sx = x; m.sz = zz; m.side = r > 0 ? 1 : -1; }
}

// ---- alive ----
const p = new Float32Array(N), leg = { hip: 0, roll: 0, knee: 0 }, REACH = THIGH + SHIN - 0.012;
/** The leg's angles for an ankle at (x, y, z) from the hip, in the hips' own space. */
function solve(x, y, z) {
  const d = clamp(Math.hypot(x, y, z), 0.24, REACH);
  leg.roll = Math.atan2(x, -y);
  leg.knee = -(Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1)));
  leg.hip = Math.asin(clamp(-z / Math.max(d, Math.hypot(x, y, z)), -1, 1)) + Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
}

function arm(L, x, z, el, hand = 0.25, y = 0) {
  const i = L < 0 ? C.lax : C.rax;
  p[i] = x; p[i + 1] = y * L; p[i + 2] = z * L; p[i + 3] = el; p[i + 4] = hand;
}
const foot = { f: 0, y: 0, tilt: 0 };
/** Where a foot is at u (0-1) of its cycle: f ahead of the hip, y off the ground, tilt of the sole (heel up is negative). */
function footAt(u, len, duty, lift, drag) {
  u -= Math.floor(u);
  if (u < duty) {
    const t = u / duty;
    foot.f = len * (0.5 - t); foot.y = 0.075 * ss(0.62, 1, t) * (1 - drag) * Math.min(1, len / 0.5); foot.tilt = -0.75 * ss(0.62, 1, t) * Math.min(1, len / 0.5) + 0.22 * (1 - ss(0, 0.16, t)) * (1 - drag);
  } else {
    const t = (u - duty) / (1 - duty), e = t * t * (3 - 2 * t);
    foot.f = len * (e - 0.5); foot.y = (0.075 * (1 - drag) * Math.min(1, len / 0.5)) * (1 - ss(0, 0.6, t)) + lift * (1 - drag * 0.85) * Math.sin(Math.PI * Math.pow(t, 0.8));
    foot.tilt = mix(-0.75, 0.22 * (1 - drag), ss(0.1, 0.9, t)) * Math.min(1, len / 0.5);
  }
}

function alive(z, rig) {
  const a = z.anim, L = z.look, Y = L.style, m = a.m || null, tier = a.tier, g = GAITS[tier] || GAITS[0];
  const ph = a.phase, go = ss(0.04, 0.55, a.speed), sw = Math.sin(ph), slow = Math.sin(ph * 0.5 + Y.odd * 6), side = Y.side;
  p.fill(0);
  const limp = tier === 0 && Y.gait === 1 ? 1 : 0, lurch = tier === 0 && Y.gait === 4 ? 1 : 0, hunch = tier === 0 && Y.gait === 2 ? 1 : 0;
  const len = g.stride * Y.beat * (0.45 + 0.55 * Math.min(1, a.speed / g.v)) * g.duty * go;
  // ---- the body ----
  const lean = g.lean * (0.45 + 0.55 * go) + 0.24 * hunch - 0.12 * lurch;
  const sway = g.sway * L.lurch * (1 + limp * 0.5 + lurch * 0.9);
  p[C.prx] = -lean * 0.3;
  p[C.pry] = (tier === 1 || tier === 2 ? 0.16 : 0.1) * Math.cos(ph) * go;
  p[C.prz] = -0.5 * sway * Math.cos(ph - 0.4) * (tier === 3 ? 1 : 0.7) - limp * side * 0.09 * (0.5 + 0.5 * Math.cos(ph + (side > 0 ? Math.PI : 0)));
  p[C.px] = (tier === 3 ? 0.05 : 0.028) * L.lurch * Math.cos(ph - 0.4) * mix(0.6, 1, go);
  p[C.spx] = -lean * 0.4 + 0.03 * Math.sin(ph * 2) * go; p[C.spy] = -p[C.pry] * 0.8; p[C.spz] = -p[C.prz] * 0.7 + 0.05 * slow * L.lurch;
  p[C.chx] = -lean * 0.45 + 0.025 * Math.sin(ph * 2 + 1); p[C.chy] = -p[C.pry] * 0.9 + 0.06 * slow; p[C.chz] = sway * 0.55 * Math.cos(ph - 1.1) + 0.1 * lurch * Math.sin(ph * 0.5);
  const fast = tier === 1 || tier === 2;
  const jerk = fast ? Math.sin(ph * 1.7) * 0.12 + Math.pow(Math.max(0, Math.sin(ph * 0.61 + Y.odd * 9)), 14) * 0.45 : 0;   // now and then the head snaps aside
  p[C.hdx] = lean * 0.75 + 0.05 * Math.sin(ph * 2 - 0.8) + (fast ? Math.sin(ph * 2.9) * 0.05 : 0) - 0.22 * hunch + 0.3 * lurch;
  p[C.hdy] = 0.2 * Math.sin(ph * 0.37 + Y.odd * 5) + jerk * side;
  p[C.hdz] = L.tilt * 1.1 + jerk * 0.6 + (tier === 3 ? 0.16 * slow : 0.05 * slow);
  p[C.jaw] = -(0.08 + 0.16 * Y.droop + 0.1 * Math.max(0, Math.sin(ph * 0.9 + Y.odd * 4)) + (fast ? 0.14 : 0));
  // ---- arms ----
  const rL = 0.35 * Math.sin(ph + 1) * 0.35, rR = 0.35 * Math.sin(ph) * 0.35;
  if (tier === 0) {
    if (Y.gait === 2) for (const s of [-1, 1]) arm(s, 0.3 + s * sw * 0.2 * go, 0.09, 0.22 + 0.1 * Y.odd, 0.35);
    else if (Y.gait === 3) { arm(side, 1.3 - L.armL + rL, 0.1, 0.35, 0.3, -0.15); arm(-side, 0.16 + 0.3 * Math.sin(ph - 0.9) * go, 0.05 + 0.05 * Math.cos(ph - 0.9), 0.1, 0.1, 0.7); }
    else if (Y.gait === 1) { arm(side, 0.5 + 0.12 * sw, 0.28, 0.75, 0.5); arm(-side, 1.1 - L.armR + rR, 0.16, 0.4, 0.4); }
    else if (Y.gait === 4) { arm(-1, 0.75 + 0.45 * Math.sin(ph * 0.5) + rL, 0.3, 0.5, 0.5); arm(1, 0.75 - 0.45 * Math.sin(ph * 0.5) + rR, 0.3, 0.5, 0.5); }
    else { arm(-1, 1.38 - L.armL + rL, 0.08, 0.3 + L.armR * 0.6, 0.45, -0.1); arm(1, 1.38 - L.armR + rR, 0.08, 0.3 + L.armL * 0.6, 0.45, -0.1); }
  } else if (tier === 1) {
    if (Y.gait === 0) { arm(-1, 1.15 - L.armL - sw * 0.42 * go, 0.22, 0.5 + 0.2 * sw, 0.4); arm(1, 1.15 - L.armR + sw * 0.42 * go, 0.22, 0.5 - 0.2 * sw, 0.4); }
    else { arm(side, 1.5 - L.armL + rL, 0.12, 0.3, 0.5); arm(-side, 0.25 + side * sw * 0.7 * go, 0.2, 0.9, 0.3); }
  } else if (tier === 2) {
    if (Y.gait === 0) for (const s of [-1, 1]) arm(s, 0.3 + s * sw * 0.95 * go, 0.16, 1.15 + s * sw * 0.35, 0.2);
    else if (Y.gait === 1) for (const s of [-1, 1]) arm(s, -0.55 * go + 0.2 + s * sw * 0.28, 0.32, 0.25, 0.3);
    else for (const s of [-1, 1]) arm(s, 1.05 + s * sw * 0.35 * go, 0.42, 0.95, 0.7);
  } else for (const s of [-1, 1]) arm(s, 0.4 + 0.18 * Math.sin(ph + s), 0.42, 0.45, 0.35);
  if (a.yOff < -0.05 && !a.climb) {             // clawing its way out of the ground
    const k = ss(0.05, 0.5, -a.yOff);
    for (const s of [-1, 1]) { const i = s < 0 ? C.lax : C.rax; p[i] = mix(p[i], 2.3 + 0.4 * Math.sin(ph * 3 + s * 1.6), k); p[i + 2] = mix(p[i + 2], s * 0.25, k); p[i + 3] = mix(p[i + 3], 0.7, k); }
    p[C.hdx] += 0.5 * k;
  }
  // ---- being hit ----
  let stagger = 0;
  if (m) {
    p[C.spx] += m.pitch * 0.45; p[C.chx] += m.pitch * 0.75; p[C.spz] += m.roll * 0.45; p[C.chz] += m.roll * 0.65; p[C.chy] += m.twist; p[C.spy] += m.twist * 0.35;
    p[C.hdx] += m.nod; p[C.hdz] += m.tip; p[C.jaw] -= Math.min(0.35, Math.abs(m.nod) * 0.7);
    const fling = Math.min(1, Math.abs(m.pitch) + Math.abs(m.twist));
    p[C.laz] -= fling * 0.5; p[C.raz] += fling * 0.5; p[C.lax] += m.twist * 0.6; p[C.rax] -= m.twist * 0.6;
    if (m.stumble > 0) {
      const t = 1 - m.stumble; stagger = Math.sin(Math.PI * Math.pow(t, 0.6));
      p[C.pz] += m.sz * 0.17 * stagger; p[C.px] += m.sx * 0.14 * stagger;
      p[C.prx] += m.sz * 0.2 * stagger; p[C.prz] -= m.sx * 0.2 * stagger; p[C.spx] += m.sz * 0.16 * stagger; p[C.hdx] -= m.sz * 0.28 * stagger;
      p[C.laz] -= 0.75 * stagger; p[C.raz] += 0.75 * stagger; p[C.lex] += 0.3 * stagger; p[C.rex] += 0.3 * stagger;
      p[C.lax] = mix(p[C.lax], 0.7 + 0.5 * m.side, stagger * 0.7); p[C.rax] = mix(p[C.rax], 0.7 - 0.5 * m.side, stagger * 0.7);
    }
  }
  // ---- swings: they land at ZM.attackWindup, 0.44 of the way through ----
  if (a.attack >= 0) swing(z, a.attack, m ? m.swing : 0);
  // ---- legs: the feet stay where they land, so the hips go up and down over them ----
  if (a.climb) {
    const s2 = Math.sin(ph * 1.6);
    arm(-1, 2.55 + 0.35 * s2, 0.12, 0.45 - 0.35 * s2, 0.5); arm(1, 2.55 - 0.35 * s2, 0.12, 0.45 + 0.35 * s2, 0.5);
    p[C.llx] = 0.8 + 0.5 * s2; p[C.lkx] = -1.3 - 0.4 * s2; p[C.rlx] = 0.8 - 0.5 * s2; p[C.rkx] = -1.3 + 0.4 * s2;
    p[C.llz] = -0.12; p[C.rlz] = 0.12; p[C.hdx] += 0.35; p[C.prx] = -0.1; p[C.py] = -0.03;
    return p;
  }
  const u = ph / TAU, dip = m ? [m.dipL, m.dipR] : [0, 0], hipX = rig.hipR.position.x, cap = (REACH - 0.004) ** 2, feet = [];
  let high = HIP - g.low - 0.05 * hunch;
  for (const i of [0, 1]) {
    const s = i ? 1 : -1, drag = limp && s === side ? 1 : 0;
    footAt(u + (i ? 0.5 + 0.04 * Y.odd : 0), len * (drag ? 0.72 : 1), g.duty, g.lift * (0.8 + 0.4 * Y.droop) * go, drag);
    let f = foot.f + g.lean * 0.1, y = foot.y, x = s * (hipX + g.wide + 0.012);
    if (stagger && s === m.side) { f -= m.sz * 0.36 * stagger; x += m.sx * 0.22 * stagger; y += 0.05 * Math.sin(Math.PI * Math.min(1, (1 - m.stumble) * 2.2)); }
    if (!go) f += s * side * 0.05;
    if (drag) y += 0.045;                        // (it scrapes along on its toes)
    feet.push([x, y, f, foot.tilt, drag]);
    const dx = x - s * hipX - p[C.px], dz = -f - p[C.pz];
    high = Math.min(high, y + ANKLE + Math.sqrt(Math.max(0.1, cap - dx * dx - dz * dz)));
  }
  p[C.py] = high - HIP - 0.13 * ss(0, 1, Math.max(...dip)) - 0.05 * stagger - (a.attack >= 0 ? 0.03 * Math.sin(Math.PI * a.attack) : 0);
  const cy = Math.cos(p[C.pry]), sy = Math.sin(p[C.pry]), cx = Math.cos(p[C.prx]), sx = Math.sin(p[C.prx]), cz = Math.cos(p[C.prz]), sz = Math.sin(p[C.prz]);
  for (const i of [0, 1]) {
    const s = i ? 1 : -1, [fx, fy, f, tilt, drag] = feet[i];
    // the hips are turned: into their space, back through y, x, z
    const X = fx - p[C.px], Y0 = fy + ANKLE - HIP - p[C.py], Z = -f - p[C.pz];
    const x1 = X * cy - Z * sy, z1 = X * sy + Z * cy, y2 = Y0 * cx + z1 * sx, z2 = -Y0 * sx + z1 * cx;
    solve(x1 * cz + y2 * sz - s * hipX, -x1 * sz + y2 * cz, z2);
    const k = i ? C.rlx : C.llx;
    p[k] = leg.hip; p[k + 1] = leg.roll; p[k + 2] = leg.knee; p[k + 3] = clamp(-(leg.hip + leg.knee) - p[C.prx] + tilt - 0.25 * drag, -1.1, 0.7);
  }
  return p;
}

/** One of four swings: both hands down from above, a hook from the right or the left, a lunge with the teeth. */
function swing(z, t, kind) {
  const gone = z.look.missing || 0;                                         // (an arm it has no forearm on: the other one swings)
  if (gone && (kind === 0 || kind === 3 || (kind === 1 ? 1 : -1) === gone)) kind = gone < 0 ? 1 : 2;
  const w = ss(0, 0.14, t) * (1 - ss(0.72, 1, t)), up = ss(0, 0.3, t), hit = ss(0.3, 0.46, t), after = ss(0.5, 0.8, t);
  const to = (i, v) => { p[i] = mix(p[i], v, w); }, add = (i, v) => { p[i] += v * w; };
  const S = (s, x, zz, el, hand, y = 0) => { const i = s < 0 ? C.lax : C.rax; to(i, x); to(i + 1, y * s); to(i + 2, zz * s); to(i + 3, el); to(i + 4, hand); };
  add(C.jaw, -0.25 * up);
  if (kind === 0) {
    for (const s of [-1, 1]) S(s, mix(2.75, 0.75, hit) - 0.2 * after, mix(0.35, 0.05, hit), mix(1.05, 0.25, hit), mix(-0.3, 0.6, hit));
    add(C.spx, mix(0.18, -0.3, hit) * up); add(C.chx, mix(0.2, -0.32, hit) * up); add(C.hdx, mix(-0.1, 0.35, hit));
  } else if (kind === 3) {
    for (const s of [-1, 1]) S(s, mix(1.0, 1.55, hit), mix(0.75, 0.02, hit), mix(1.2, 0.3, hit), 0.5, mix(0, -0.35, hit));
    add(C.pz, mix(0.05, -0.16, hit) * up); add(C.spx, mix(0.12, -0.28, hit) * up); add(C.hdx, mix(0.35, -0.12, hit)); add(C.jaw, -0.2 * up * (1 - 0.8 * ss(0.44, 0.52, t)));
  } else {
    const s = kind === 1 ? 1 : -1;
    S(s, mix(1.55, 1.25, hit), mix(1.35, -0.55, hit), mix(1.0, 0.4, hit), mix(-0.3, 0.5, hit));
    S(-s, 0.85, 0.3, 0.8, 0.4);
    add(C.chy, s * mix(-0.55, 0.62, hit) * up); add(C.spy, s * mix(-0.25, 0.3, hit) * up); add(C.spx, -0.16 * hit); add(C.hdy, s * mix(0.45, -0.45, hit) * up);
  }
}

// ---- dying ----
/** Lying poses and the ones on the way; what isn't named is 0. Side s: -1 left, 1 right (mirrored by `flip`). */
const POSES = {
  thrown: { prx: 0.55, spx: 0.2, chx: 0.25, hdx: -0.35, jaw: -0.35, lax: 1.5, laz: -0.7, lex: 0.5, rax: 1.1, raz: 0.9, rex: 0.7, llx: 0.55, llz: -0.1, lkx: -0.75, lfx: 0.1, rlx: 0.95, rlz: 0.14, rkx: -0.85, rfx: 0 },
  back: { prx: 1.55, spx: 0.02, chx: -0.03, hdx: 0.06, hdy: 0.55, jaw: -0.4, lax: -0.16, laz: -1.15, lex: 0.35, lhx: 0.2, rax: -0.12, raz: 0.62, rex: 0.6, rhx: 0.2, llx: 0.02, llz: -0.16, lkx: -0.06, lfx: -0.5, rlx: 0.72, rlz: 0.34, rkx: -1.3, rfx: -0.4 },
  sprawl: { prx: 1.55, pry: 0.2, chy: 0.12, hdx: 0.1, hdy: -0.7, jaw: -0.3, lax: -0.2, laz: -2.1, lex: 0.5, rax: -0.14, raz: 1.5, rex: 0.25, llx: 0.0, llz: -0.32, lkx: -0.1, lfx: -0.55, rlx: 0.02, rlz: 0.26, rkx: -0.08, rfx: -0.5 },
  knees: { prx: 0.06, spx: -0.16, chx: -0.22, hdx: -0.4, jaw: -0.3, lax: 0.15, laz: -0.12, lex: 0.2, rax: 0.1, raz: 0.14, rex: 0.3, llx: 0.18, llz: -0.08, lkx: -1.72, lfx: -0.9, rlx: 0.1, rlz: 0.1, rkx: -1.62, rfx: -0.9 },
  front: { prx: -1.53, spx: 0.03, chx: 0.05, hdx: 0.12, hdy: 1.0, jaw: -0.2, lax: 2.7, laz: -0.5, lex: 0.65, lhx: 0.1, rax: 0.12, raz: 0.32, rex: 0.12, llx: 0.02, llz: -0.12, lkx: -0.08, lfx: -1.15, rlx: 0.14, rlz: 0.22, rkx: -0.42, rfx: -1.1 },
  dive: { prx: -1.05, spx: -0.1, chx: 0.1, hdx: 0.5, jaw: -0.35, lax: 1.9, laz: -0.3, lex: 0.5, rax: 1.5, raz: 0.4, rex: 0.7, llx: -0.35, llz: -0.08, lkx: -0.7, lfx: -0.9, rlx: 0.25, rlz: 0.1, rkx: -1.2, rfx: -0.6 },
  skid: { prx: -1.5, spx: 0.06, chx: 0.08, hdx: 0.2, hdy: -0.9, jaw: -0.3, lax: 2.95, laz: -0.25, lex: 0.25, rax: 2.5, raz: 0.55, rex: 0.8, llx: 0.0, llz: -0.2, lkx: -0.12, lfx: -1.15, rlx: 0.05, rlz: 0.16, rkx: -0.75, rfx: -1.1 },
  // turned on its left side
  spun: { pry: 0.7, prx: 0.1, prz: 0.5, spy: 0.25, spz: 0.15, chy: 0.35, hdz: 0.3, jaw: -0.3, lax: 0.6, laz: -0.8, lex: 0.7, rax: 0.9, raz: 0.7, rex: 0.6, llx: 0.35, llz: -0.05, lkx: -0.7, rlx: 0.5, rlz: 0.1, rkx: -1.0 },
  side: { pry: 0.85, prz: 1.47, spx: -0.14, chx: -0.14, hdx: -0.1, hdz: 0.24, jaw: -0.3, lax: 1.75, laz: 0.02, lex: 0.5, rax: 0.85, raz: 0.0, rex: 0.75, llx: 0.3, llz: 0.03, lkx: -0.5, lfx: -0.5, rlx: 0.72, rlz: -0.12, rkx: -1.05, rfx: -0.4 },
  fold: { prx: 0.2, spx: -0.3, chx: -0.3, hdx: -0.55, jaw: -0.3, lax: 0.25, laz: -0.2, lex: 0.35, rax: 0.3, raz: 0.24, rex: 0.4, llx: 1.05, llz: -0.18, lkx: -2.1, lfx: 0.2, rlx: 0.8, rlz: 0.22, rkx: -2.0, rfx: 0.1 },
  heap: { pry: 0.4, prx: 0.15, prz: 1.4, spx: -0.3, chx: -0.3, hdx: -0.3, hdz: 0.25, jaw: -0.35, lax: 1.2, laz: 0.0, lex: 1.0, rax: 0.7, raz: 0.02, rex: 0.6, llx: 1.0, llz: 0, lkx: -1.75, lfx: -0.3, rlx: 1.25, rlz: -0.1, rkx: -1.9, rfx: -0.3 }
};
/** Each fall: [seconds, pose] in turn; slide: metres it carries on ahead, per m/s it was doing. */
const FALLS = {
  back: { keys: [[0.24, 'thrown'], [0.62, 'back']] }, blown: { keys: [[0.16, 'thrown'], [0.5, 'sprawl']], slide: -0.45 },
  knees: { keys: [[0.38, 'knees'], [0.62, 'knees'], [1.02, 'front']] }, front: { keys: [[0.26, 'knees'], [0.62, 'front']] },
  dive: { keys: [[0.22, 'dive'], [0.46, 'skid']], slide: 0.17 }, spin: { keys: [[0.26, 'spun'], [0.66, 'side']] },
  crumple: { keys: [[0.34, 'fold'], [0.78, 'heap']] }
};
const target = {};
const PAIRS = [['lax', 'rax', 1], ['lay', 'ray', 1], ['laz', 'raz', -1], ['lex', 'rex', 1], ['lhx', 'rhx', 1], ['llx', 'rlx', 1], ['llz', 'rlz', -1], ['lkx', 'rkx', 1], ['lfx', 'rfx', 1]];
const TURNS = ['pry', 'prz', 'spy', 'spz', 'chy', 'chz', 'hdy', 'hdz', 'px'];
function keyOf(name, flip) {
  const key = name + flip;
  if (target[key]) return target[key];
  const o = new Float32Array(N), P = POSES[name];
  for (const n of Object.keys(P)) o[C[n]] = P[n];
  if (flip < 0) {
    for (const n of TURNS) o[C[n]] *= -1;
    for (const [l, r, s] of PAIRS) { const x = o[C[l]]; o[C[l]] = o[C[r]] * s; o[C[r]] = x * s; }
  }
  return (target[key] = o);
}

/** Which way it goes down: by where the last shot came from, how hard it hit, and how fast the zombie was. */
function chooseFall(z, m) {
  if (m.only) return fallOf(z, m, m.only);   // (the picture harness asks for one)
  const fresh = m.since < 0.6, r = hash((z.id || 0) * 5.1 + 2), speed = z.anim.speed, hz = fresh ? m.hz : 0, hx = fresh ? m.hx : 0;
  let kind;
  if (m.zone === 'blast' && fresh) kind = hz > -0.3 ? 'blown' : 'dive';
  else if (z.anim.tier !== 3 && speed > 2.3 && r < 0.62) kind = 'dive';
  else if (Math.abs(hx) > 0.72) kind = r < 0.75 ? 'spin' : 'crumple';
  else if (hz < -0.4) kind = r < 0.6 ? 'front' : 'dive';
  else if (fresh && m.power > 0.6) kind = r < 0.7 ? 'back' : 'spin';
  else kind = r < 0.3 ? 'back' : r < 0.52 ? 'knees' : r < 0.76 ? 'crumple' : 'spin';
  return fallOf(z, m, kind);
}
function fallOf(z, m, kind) {
  const hx = m.since < 0.6 ? m.hx : 0, speed = z.anim.speed;
  const flip = Math.abs(hx) > 0.4 ? (hx < 0 ? 1 : -1) : hash((z.id || 0) * 9.3) < 0.5 ? 1 : -1;
  const F = FALLS[kind], slide = (F.slide || 0) * (F.slide < 0 ? 1 : Math.min(speed, 4.6));
  return { kind, flip, keys: F.keys, slide, pace: 0.9 + 0.25 * hash((z.id || 0) + 0.5) };
}

/** What can touch the ground, with how far its middle stays above it (metres; the torso's by the build). */
const TOUCH = [['pelvis', 0, 0, 0.1, 1], ['chest', 0, 0.1, 0.115, 1], ['head', 0, 0.16, 0.092, 0], ['shL', 0, 0, 0.055, 1], ['shR', 0, 0, 0.055, 1], ['elL', 0, 0, 0.042, 0], ['elR', 0, 0, 0.042, 0],
  ['haL', 0, -0.07, 0.03, 0], ['haR', 0, -0.07, 0.03, 0], ['hipL', 0, 0, 0.075, 1], ['hipR', 0, 0, 0.075, 1], ['knL', 0, 0, 0.055, 0], ['knR', 0, 0, 0.055, 0], ['ftL', 0, 0, 0.06, 0], ['ftR', 0, 0, 0.06, 0],
  ['ftL', -0.15, -0.055, 0.035, 0], ['ftR', -0.15, -0.055, 0.035, 0]];

function falling(z, rig) {
  const a = z.anim, m = state(z), t = a.fall;
  if (!m.fall) { m.from = Float32Array.from(m.pose); m.fall = chooseFall(z, m); }
  const F = m.fall, T = t * F.pace;
  let A = m.from, start = 0;
  p.set(m.from);
  F.keys.forEach(([end, name], i) => {
    const B = keyOf(name, F.flip), last = i === F.keys.length - 1;
    if (T > start) {
      const k = clamp((T - start) / (end - start)), late = clamp((T - start - 0.05) / (end - start + 0.06));
      const e = last ? k ** 1.7 : ss(0, 1, k), el = last ? ss(0, 1, late) : ss(0, 1, k);   // (it speeds up as it goes down; the limbs come a little after)
      for (let c = 0; c < N; c++) p[c] = mix(A[c], B[c], c < LIMBS ? e : el);
    }
    A = B; start = end;
  });
  // no two lie alike
  const id = z.id || 0, ease = ss(0, 0.6, t);
  for (const c of [C.pry, C.chy, C.hdy, C.hdz, C.laz, C.lex, C.raz, C.rex, C.llz, C.rlz]) p[c] += (hash(id + c * 3.7) - 0.5) * (c === C.pry ? 0.9 : 0.34) * ease;
  p[C.pz] = m.from[C.pz] * (1 - ease) - F.slide * (1 - (1 - clamp(t / 0.75)) ** 2);
  // the last shot still shows, and it settles with a small jolt
  p[C.chx] += m.pitch * 0.5; p[C.chy] += m.twist * 0.7; p[C.hdx] += m.nod * 0.8; p[C.hdz] += m.tip * 0.8;
  const land = T - start;
  if (land > 0 && land < 0.35) { const j = Math.sin(land / 0.35 * Math.PI) * (1 - land / 0.35); p[C.lex] += 0.3 * j; p[C.rex] += 0.25 * j; p[C.lkx] -= 0.22 * j; p[C.hdx] += 0.12 * j; }
  p[C.py] = 0;
  apply(p, rig);
  rig.root.updateMatrixWorld(true);
  let low = 9;
  const wide = z.look.build.w;
  for (const [n, zz, y, r, bulk] of TOUCH) { const e = rig[n].matrixWorld.elements; low = Math.min(low, e[5] * y + e[9] * zz + e[13] - r * (bulk ? wide : 1)); }
  p[C.py] = -low;
  rig.pelvis.position.y = HIP - low;
}

function apply(q, r) {
  r.pelvis.position.set(q[C.px], HIP + q[C.py], q[C.pz]);
  r.pelvis.rotation.set(q[C.prx], q[C.pry], q[C.prz]);
  r.spine.rotation.set(q[C.spx], q[C.spy], q[C.spz]); r.chest.rotation.set(q[C.chx], q[C.chy], q[C.chz]);
  r.head.rotation.set(q[C.hdx], q[C.hdy], q[C.hdz]); r.jaw.rotation.x = q[C.jaw];
  r.shL.rotation.set(q[C.lax], q[C.lay], q[C.laz]); r.elL.rotation.x = q[C.lex]; r.haL.rotation.x = q[C.lhx];
  r.shR.rotation.set(q[C.rax], q[C.ray], q[C.raz]); r.elR.rotation.x = q[C.rex]; r.haR.rotation.x = q[C.rhx];
  r.hipL.rotation.set(q[C.llx], 0, q[C.llz]); r.knL.rotation.x = q[C.lkx]; r.ftL.rotation.x = q[C.lfx];
  r.hipR.rotation.set(q[C.rlx], 0, q[C.rlz]); r.knR.rotation.x = q[C.rkx]; r.ftR.rotation.x = q[C.rfx];
}

export function pose(z, rig) {
  if (z.anim.fall > 0) falling(z, rig);
  else { apply(alive(z, rig), rig); state(z).pose.set(p); }
  rig.root.updateMatrixWorld(true);
}
