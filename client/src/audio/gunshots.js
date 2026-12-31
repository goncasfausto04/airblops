/**
 * Gunshots — renderShot(kind, { suppressed, far, rate, clip, take }) makes
 * one mono take at the playback rate. GUN_KINDS lists the banks sfx.js warms.
 * Unsuppressed guns mix a short recorded core with individually varied pressure,
 * mechanical motion and outdoor decay. The suppressed banks stay independent.
 * clip(name) supplies a mono recording and its rate (recordings.js).
 */
// core, speed, recorded level, snap [gain, decay], thump [gain, Hz, decay],
// action [gain, Hz, back, home], diffuse tail [near level, far level, decay, top Hz]. Times in seconds.
const GUNS = {
  rifle:   { core: 'rifle',  speed: 1,    level: 1,    snap: [0.07, 0.0014], thump: [0.05, 98, 0.016], action: null,                        tail: [0.12, 0.27, 0.135, 1750], len: 0.75 },
  bullpup: { core: 'rifle',  speed: 0.91, level: 0.88, snap: [0.26, 0.0021], thump: [0.19, 91, 0.018], action: [0.19, 1830, 0.021, 0.061], tail: [0.40, 0.48, 0.165, 1330], len: 0.92 },
  scar:    { core: 'rifle',  speed: 0.80, level: 0.90, snap: [0.34, 0.0023], thump: [0.32, 78, 0.024], action: [0.20, 1560, 0.024, 0.070], tail: [0.62, 0.62, 0.205, 1290], len: 1.10 },
  battle:  { core: 'rifle',  speed: 0.8,  level: 0.92, snap: [0.42, 0.0022], thump: [0.4, 78, 0.024], action: [0.2, 1560, 0.022, 0.064], tail: [0.72, 0.7, 0.2, 1300], len: 1.15 },
  smg:     { core: 'pistol', speed: 1.16, level: 0.55, snap: [0.63, 0.0012], thump: [0.43, 122, 0.012], action: [0.16, 2220, 0.014, 0.041], tail: [0.44, 0.37, 0.108, 1570], len: 0.60 },
  ump:     { core: 'pistol', speed: 0.84, level: 0.70, snap: [0.36, 0.0019], thump: [0.66, 94, 0.017], action: [0.15, 1580, 0.020, 0.058], tail: [0.46, 0.42, 0.132, 1300], len: 0.74 },
  bizon:   { core: 'pistol', speed: 1.03, level: 0.58, snap: [0.55, 0.0013], thump: [0.5, 108, 0.014], action: [0.2, 1880, 0.018, 0.052], tail: [0.46, 0.4, 0.118, 1480], len: 0.66 },
  lmg:     { core: 'rifle',  speed: 0.85, level: 0.8,  snap: [0.53, 0.0018], thump: [0.27, 85, 0.023], action: [0.21, 1430, 0.019, 0.051], tail: [0.75, 0.68, 0.172, 1290], len: 1.05 },
  negev:   { core: 'rifle',  speed: 0.96, level: 0.76, snap: [0.62, 0.0015], thump: [0.21, 97, 0.018], action: [0.25, 1750, 0.016, 0.043], tail: [0.62, 0.55, 0.150, 1420], len: 0.92 },
  sniper:  { core: 'sniper', speed: 0.96, level: 0.88, snap: [0.77, 0.0022], thump: [0.60, 66, 0.04], action: null,                        tail: [1.92, 1.36, 0.425, 1380], len: 2.40 },
  boltrifle: { core: 'sniper', speed: 1.1, level: 0.8, snap: [0.74, 0.0021], thump: [0.52, 76, 0.031], action: null,                      tail: [1.5, 1.12, 0.33, 1420], len: 1.85 },
  shotgun: { core: 'shotgun', speed: 0.94, level: 0.83, snap: [0.63, 0.0028], thump: [0.55, 71, 0.033], action: null,                       tail: [1.24, 1.02, 0.260, 1080], len: 1.60 },
  autoshotgun: { core: 'shotgun', speed: 1.07, level: 0.78, snap: [0.68, 0.0024], thump: [0.48, 82, 0.026], action: [0.23, 1480, 0.034, 0.092], tail: [0.92, 0.8, 0.19, 1220], len: 1.25 },
  glock:   { core: 'pistol', speed: 1.09, level: 0.56, snap: [0.72, 0.0011], thump: [0.39, 141, 0.011], action: [0.14, 2880, 0.014, 0.043], tail: [0.4, 0.31, 0.102, 1710], len: 0.56 },
  fiveseven: { core: 'pistol', speed: 1.2, level: 0.72, snap: [0.78, 0.0012], thump: [0.42, 134, 0.012], action: [0.13, 2700, 0.015, 0.046], tail: [0.52, 0.44, 0.122, 1850], len: 0.64 },
  pistol:  { core: 'pistol', speed: 0.95, level: 0.66, snap: [0.63, 0.0014], thump: [0.36, 119, 0.012], action: [0.13, 2530, 0.017, 0.051], tail: [0.39, 0.40, 0.124, 1450], len: 0.70 },
  magnum:  { core: 'sniper', speed: 1.28, level: 0.68, snap: [0.67, 0.0019], thump: [0.58, 80, 0.025], action: [0.20, 1690, 0.026, 0.085], tail: [1.15, 0.78, 0.187, 1310], len: 1.22 }
};

// A suppressed gun is its own recipe (renderQuiet), fitted to recordings of real ones: a low thump and a bright
// burst of venting gas (the user picked a short one for the M4A1-S, a longer one for the USP-S), with a hole
// between 200 and 1000 Hz. Energy in that hole, or any ringing mode, is what made two earlier versions sound
// like a straw and then a hollow stick (round 66).
// snap: [gain, decay s] · thump: [gain, Hz, decay s] · gas: [gain, hold s, decay s, low cut Hz, top Hz at the start, at the end]
// action: [gain, back s, home s] or null · tail: [gain, decay s] · len: s
const QUIET = {
  rifle:  { snap: [1.5, 0.0038], thump: [0.8, 84, 0.014], gas: [0.60, 0.007, 0.013, 1500, 11000, 4500], action: [0.55, 0.030, 0.062], tail: [0.035, 0.12], len: 0.6 },
  pistol: { snap: [0.9, 0.0024], thump: [0.65, 92, 0.014], gas: [0.75, 0.013, 0.019, 1700, 10000, 4500], action: [0.46, 0.032, 0.064], tail: [0.025, 0.09], len: 0.45 },
  // the ones a screw-on suppressor makes (round 78; shared/attachments.js), built by the same rule from the two above:
  // a bigger round, a lower and longer thump and gas; the bolt and the pump work by hand (no action)
  bullpup: { snap: [1.45, 0.0038], thump: [0.82, 80, 0.015], gas: [0.6, 0.007, 0.014, 1450, 10500, 4400], action: [0.6, 0.032, 0.066], tail: [0.035, 0.12], len: 0.6 },
  scar:    { snap: [1.55, 0.0041], thump: [0.92, 74, 0.017], gas: [0.62, 0.008, 0.016, 1400, 10300, 4100], action: [0.62, 0.034, 0.074], tail: [0.04, 0.14], len: 0.65 },
  battle:  { snap: [1.6, 0.0041], thump: [0.95, 75, 0.017], gas: [0.63, 0.009, 0.016, 1400, 10500, 4100], action: [0.6, 0.032, 0.068], tail: [0.04, 0.14], len: 0.7 },
  smg:     { snap: [1.0, 0.0026], thump: [0.6, 100, 0.012], gas: [0.62, 0.008, 0.012, 1600, 11000, 4800], action: [0.5, 0.024, 0.05], tail: [0.03, 0.1], len: 0.5 },
  ump:     { snap: [1.05, 0.003], thump: [0.72, 88, 0.014], gas: [0.66, 0.010, 0.016, 1500, 10000, 4400], action: [0.52, 0.030, 0.062], tail: [0.03, 0.1], len: 0.52 },
  bizon:   { snap: [1.05, 0.0028], thump: [0.66, 92, 0.013], gas: [0.62, 0.009, 0.013, 1500, 10500, 4600], action: [0.56, 0.028, 0.058], tail: [0.03, 0.1], len: 0.52 },
  lmg:     { snap: [1.5, 0.004], thump: [0.9, 78, 0.016], gas: [0.62, 0.008, 0.015, 1400, 10500, 4200], action: [0.6, 0.028, 0.058], tail: [0.04, 0.13], len: 0.65 },
  negev:   { snap: [1.4, 0.0036], thump: [0.8, 85, 0.014], gas: [0.6, 0.007, 0.013, 1500, 10800, 4500], action: [0.62, 0.024, 0.05], tail: [0.035, 0.12], len: 0.58 },
  sniper:  { snap: [1.8, 0.0045], thump: [1.1, 68, 0.022], gas: [0.7, 0.012, 0.022, 1300, 10500, 3800], action: null, tail: [0.05, 0.2], len: 0.9 },
  boltrifle: { snap: [1.7, 0.0043], thump: [1.0, 73, 0.02], gas: [0.66, 0.010, 0.019, 1350, 10500, 4000], action: null, tail: [0.045, 0.17], len: 0.8 },
  shotgun: { snap: [1.2, 0.004], thump: [1.15, 72, 0.024], gas: [0.85, 0.016, 0.03, 1100, 9000, 3200], action: null, tail: [0.05, 0.2], len: 0.9 },
  autoshotgun: { snap: [1.15, 0.0037], thump: [1.05, 80, 0.021], gas: [0.78, 0.013, 0.025, 1200, 9500, 3500], action: [0.6, 0.036, 0.092], tail: [0.045, 0.16], len: 0.75 },
  glock:   { snap: [0.87, 0.002], thump: [0.6, 108, 0.012], gas: [0.68, 0.011, 0.016, 1800, 9500, 4700], action: [0.49, 0.026, 0.053], tail: [0.024, 0.08], len: 0.42 },
  fiveseven: { snap: [0.95, 0.002], thump: [0.55, 112, 0.012], gas: [0.7, 0.010, 0.016, 1800, 10500, 4800], action: [0.48, 0.028, 0.056], tail: [0.026, 0.09], len: 0.43 },
  magnum:  { snap: [1.3, 0.003], thump: [0.85, 82, 0.018], gas: [0.8, 0.014, 0.024, 1500, 10000, 4000], action: [0.4, 0.036, 0.09], tail: [0.04, 0.15], len: 0.6 }
};

export const GUN_KINDS = [['ion', false], ...Object.keys(GUNS).map((k) => [k, false]), ...Object.keys(QUIET).map((k) => [k, true])];

const rnd = () => Math.random() * 2 - 1;
const vary = (v, by) => v * (1 + rnd() * by);

/** Two-pole low-pass in place, its cutoff given by hz(t). */
function lowpass(x, rate, hz) {
  let a = 0, b = 0, k = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % 16 === 0) k = 1 - Math.exp(-2 * Math.PI * Math.min(hz(i / rate), rate * 0.45) / rate);
    a += k * (x[i] - a); b += k * (a - b); x[i] = b;
  }
  return x;
}

/** One-pole high-pass in place. */
function highpass(x, rate, hz) {
  const k = 1 - Math.exp(-2 * Math.PI * hz / rate);
  let a = 0;
  for (let i = 0; i < x.length; i++) { a += k * (x[i] - a); x[i] -= a; }
  return x;
}

/** A blast wave's pressure: straight up, down through zero after `phase` s, a shallow suction after. */
function friedlander(out, rate, gain, phase) {
  const n = Math.min(out.length, Math.ceil(phase * 10 * rate));
  for (let i = 0; i < n; i++) { const u = i / rate / phase; out[i] += gain * (1 - u) * Math.exp(-u); }
}

/** A low knock: a sine that dies within a cycle or two, so it has weight but no note. */
function knock(out, rate, gain, hz, tau) {
  const n = Math.min(out.length, Math.ceil(tau * 9 * rate)), w = 2 * Math.PI * hz / rate;
  for (let i = 0; i < n; i++) out[i] += gain * Math.sin(w * i) * Math.exp(-i / rate / tau);
}

/** Metal on metal: a tick of noise and a few short modes that don't line up into a note. */
function clack(out, rate, at, gain, hz) {
  const i0 = Math.floor(at * rate), n = Math.min(out.length - i0, Math.ceil(0.04 * rate));
  const modes = [[1, 0.006, 0.5], [1.59, 0.0045, 0.35], [2.43, 0.003, 0.22], [0.31, 0.009, 0.6]]
    .map(([m, tau, g]) => ({ w: 2 * Math.PI * vary(hz * m, 0.04), tau, g, p: Math.random() * 6.28 }));
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    let v = rnd() * 0.5 * Math.exp(-t / 0.003);
    for (const m of modes) v += m.g * Math.exp(-t / m.tau) * Math.sin(m.w * t + m.p);
    out[i0 + i] += gain * v;
  }
}

/** A burst of noise between two cutoffs, shaped by env(t). */
function hiss(out, rate, at, dur, gain, low, high, env) {
  const i0 = Math.floor(at * rate), n = Math.min(out.length - i0, Math.ceil(dur * rate)), x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = rnd();
  highpass(highpass(x, rate, low), rate, low);
  lowpass(x, rate, high);
  for (let i = 0; i < n; i++) out[i0 + i] += gain * x[i] * env(i / rate);
}

/** A suppressed shot: thump, snap, venting gas, the action as bare ticks of noise (nothing in it rings). */
function renderQuiet(g, far, rate) {
  const out = new Float32Array(Math.ceil((g.len + (far ? 0.2 : 0)) * rate));
  knock(out, rate, g.thump[0], vary(g.thump[1], 0.06), g.thump[2]);
  const snap = vary(g.snap[1], 0.15);
  hiss(out, rate, 0, snap * 9, g.snap[0] * 1.5, 1100, () => 9000, (t) => Math.exp(-t / snap));
  // the gas: level while it vents, then falling away, its top closing as the pressure drops
  const [gain, hold0, fall0, low, top, end] = g.gas, hold = vary(hold0, 0.15), fall = vary(fall0, 0.15);
  hiss(out, rate, 0, hold + fall * 9, gain * 2, low, (t) => end + (top - end) * Math.exp(-t / (hold + fall)),
    (t) => (1 - Math.exp(-t / 0.001)) * (t < hold ? 1 : Math.exp(-(t - hold) / fall)));
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.3);
  if (!far && g.action) for (const [at, k] of [[g.action[1], 0.8], [g.action[2], 1]]) {   // each stroke: two ticks close together
    const t0 = vary(at, 0.08);
    hiss(out, rate, t0, 0.03, g.action[0] * k * 2, 2200, () => 9000, (t) => Math.exp(-t / 0.0028));
    hiss(out, rate, t0 + 0.005 + Math.random() * 0.003, 0.03, g.action[0] * k * 1.1, 2800, () => 10000, (t) => Math.exp(-t / 0.004));
  }
  hiss(out, rate, 0, g.len, g.tail[0] * 4, 700, () => 4000, (t) => (1 - Math.exp(-t / 0.01)) * Math.exp(-t / g.tail[1]));
  if (far) lowpass(out, rate, () => 1800);
  return finish(out, rate);
}

/** No rumble below hearing, the peak at 1, and an end that fades to nothing. */
function finish(out, rate) {
  highpass(out, rate, 28);
  const n = out.length, fade = Math.floor(n * 0.25);
  let peak = 1e-6;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  for (let i = 0; i < n; i++) out[i] = (out[i] / peak) * Math.min(1, (n - 1 - i) / fade);
  return out;
}

/** The Zephyr discharges between three electrodes. Air rushes through its
 * accelerating turbine after the spark. Keep the pressure note fixed. */
function ionShot(rate, far) {
  const out = new Float32Array(Math.ceil(0.52 * rate));
  knock(out, rate, 0.7, vary(112, 0.045), 0.033);
  for (const at of [0, 0.008, 0.021]) {
    hiss(out, rate, at, 0.055, 1.25, 1150, () => 8100, (t) => Math.exp(-t / 0.006));
  }
  const rotor = vary(375, 0.045);
  hiss(out, rate, 0.012, 0.33, 1.1, 230, (t) => 660 + 3300 * t, (t) => Math.sin(Math.PI * t / 0.33) * Math.exp(-9 * t));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, speed = 1 - Math.exp(-t / 0.043);
    phase += 2 * Math.PI * rotor * (1 + 1.36 * speed) / rate;
    out[i] += (Math.sin(phase) + 0.45 * Math.sin(phase * 2.02)) * 0.18 * speed * Math.exp(-t / 0.104);
    out[i] *= Math.min(1, t / 0.0001);
  }
  if (far) lowpass(out, rate, () => 1150);
  return finish(out, rate);
}

export function renderShot(kind, { suppressed = false, far = false, rate = 44100, clip, take = 0 } = {}) {
  if (suppressed && QUIET[kind]) return renderQuiet(QUIET[kind], far, rate);
  if (kind === 'ion') return ionShot(rate, far);
  const g = GUNS[kind] || GUNS.rifle;
  const n = Math.ceil((g.len + (far ? 0.3 : 0)) * rate);
  const out = new Float32Array(n);

  // The four C takes already contain the M4's action. The other guns have
  // their own action below. Resample once per take, normally in the menu.
  const source = clip(g.core === 'rifle' ? 'rifle' + (take % 4 + 1) : g.core);
  const step = (source.rate / rate) * vary(g.speed, kind === 'rifle' ? 0.008 : 0.045);
  for (let i = 0; i < n && i * step < source.data.length - 1; i++) {
    const j = Math.floor(i * step), a = source.data[j];
    out[i] = (a + (source.data[j + 1] - a) * (i * step - j)) * g.level;
  }
  const snap = vary(g.snap[1], 0.13);
  hiss(out, rate, 0, 0.03, g.snap[0] * 2.1, 1050, () => 11300, (t) => Math.exp(-t / snap));
  friedlander(out, rate, g.snap[0] * 1.32, vary(0.0007, 0.15));
  knock(out, rate, g.thump[0], vary(g.thump[1], 0.05), g.thump[2]);
  const attack = Math.max(2, Math.round(rate * 0.0001));
  for (let i = 0; i < attack; i++) out[i] *= i / attack;

  // Distant reports lose the bolt and gain a scattered return. The listener's
  // room is handled separately by space.js, including for suppressed shots.
  if (far) {
    const dry = lowpass(out.slice(0, Math.ceil(0.24 * rate)), rate, () => 1650);
    for (const [at, gain] of [[0.021, 0.41], [0.076, 0.25], [0.158, 0.18], [0.29, 0.11]]) {
      const d = Math.round(vary(at, 0.18) * rate);
      for (let i = 0; i < dry.length; i++) out[i + d] += dry[i] * gain;
    }
  } else if (g.action) {
    const [gain, hz, back, home] = g.action;
    clack(out, rate, vary(back, 0.1), gain, hz);
    clack(out, rate, vary(home, 0.1), gain * 0.8, hz * 0.86);
  }
  const [nearGain, farGain, decay, top] = g.tail;
  const tau = vary(decay, 0.10) * (far ? 1.5 : 1);
  hiss(out, rate, 0, n / rate, far ? farGain : nearGain, 66,
    (t) => 350 + (top - 350) * Math.exp(-t / tau), (t) => (1 - Math.exp(-t / 0.012)) * Math.exp(-t / tau));
  if (far) lowpass(out, rate, (t) => 420 + 760 * Math.exp(-t / 0.06));
  return finish(out, rate);
}
