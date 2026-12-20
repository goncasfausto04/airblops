/* ==========================================================================
 * Gunshots — the guns' reports, synthesised sample by sample
 * --------------------------------------------------------------------------
 * Pure maths (no Web Audio), so a shot can carry what live nodes can't: a blast wave
 * with a true instant attack, grit, echoes and a rolling tail. sfx.js renders a few
 * variants of each gun once and plays them as buffers.
 *
 * A shot is a sum of layers (GUNS holds each gun's; the suppressed ones, QUIET, have their own recipe):
 *   crack   broadband snap, 1-3 ms: what makes it sharp
 *   blast   the muzzle's pressure wave (a Friedlander pulse), its push in the low mids
 *   thump   a heavily damped knock at 65-120 Hz, a cycle or two long, felt in the chest (its pitch never
 *           slides: a falling tone is what made the old shots go "pew")
 *   gas     the burning powder: noise whose top falls away in a few hundredths of a second
 *   action  bolt or slide clacking back and home, quiet under the rest
 *   echo    a few muffled copies off the ground and walls
 *   tail    low noise rolling away outdoors
 * all driven into a soft clipper, which glues them.
 *
 * API
 *   GUN_KINDS                                  every [kind, suppressed] pair the game fires
 *   renderShot(kind, { suppressed, far, rate }) -> Float32Array, mono, peak 1
 *                                              far: as heard from 60 m (no crack, a dull boom and more tail)
 * ========================================================================== */

// crack: [gain, decay s] · blast: [gain, positive phase s] · thump: [gain, Hz, decay s] · gas: [gain, decay s, top Hz at the start, at the end]
// action: [gain, pitch Hz, back s, home s] · tail: [gain, decay s, top Hz] · drive: how hard it clips · len: s
const GUNS = {
  rifle:   { crack: [1.04, 0.0016], blast: [1.0, 0.0006], thump: [0.71, 98, 0.015], gas: [0.64, 0.024, 4650, 700], action: [0.10, 2100, 0.020, 0.058], tail: [0.13, 0.22, 1500], drive: 1.5, len: 1.1 },
  // the AUG: the same round from a longer barrel (a little less blast, a lower thump), its action by the shooter's cheek
  bullpup: { crack: [1.0, 0.0016], blast: [0.95, 0.0006], thump: [0.74, 92, 0.016], gas: [0.6, 0.026, 4300, 650], action: [0.15, 1900, 0.022, 0.062], tail: [0.13, 0.22, 1450], drive: 1.5, len: 1.1 },
  smg:     { crack: [0.83, 0.0013], blast: [0.9, 0.0005], thump: [0.53, 118, 0.011], gas: [0.56, 0.016, 4030, 800], action: [0.15, 2500, 0.015, 0.046], tail: [0.08, 0.14, 1400], drive: 1.4, len: 0.8 },
  lmg:     { crack: [0.88, 0.0018], blast: [1.0, 0.0007], thump: [0.87, 84, 0.019], gas: [0.68, 0.03, 3844, 520], action: [0.16, 1500, 0.018, 0.052], tail: [0.14, 0.24, 1200], drive: 1.6, len: 1.1 },
  sniper:  { crack: [1.38, 0.0026], blast: [1.1, 0.0009], thump: [1.05, 66, 0.034], gas: [0.76, 0.055, 4340, 380], action: null, tail: [0.24, 0.55, 1300], drive: 1.8, len: 2.4 },
  shotgun: { crack: [0.77, 0.002], blast: [1.1, 0.0011], thump: [1.12, 70, 0.030], gas: [0.80, 0.05, 2852, 360], action: null, tail: [0.18, 0.36, 950], drive: 1.7, len: 1.6 },
  glock:   { crack: [0.93, 0.0011], blast: [0.92, 0.00045], thump: [0.46, 138, 0.010], gas: [0.42, 0.013, 3700, 960], action: [0.16, 3000, 0.014, 0.043], tail: [0.075, 0.13, 1650], drive: 1.25, len: 0.72 },
  pistol:  { crack: [0.88, 0.0013], blast: [0.95, 0.0005], thump: [0.50, 122, 0.011], gas: [0.48, 0.016, 4030, 900], action: [0.13, 2700, 0.016, 0.05], tail: [0.08, 0.15, 1500], drive: 1.3, len: 0.8 },
  magnum:  { crack: [1.16, 0.002], blast: [1.15, 0.0008], thump: [0.90, 80, 0.022], gas: [0.72, 0.034, 4092, 520], action: [0.10, 1800, 0.026, 0.085], tail: [0.17, 0.32, 1300], drive: 1.6, len: 1.4 }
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
  smg:     { snap: [1.0, 0.0026], thump: [0.6, 100, 0.012], gas: [0.62, 0.008, 0.012, 1600, 11000, 4800], action: [0.5, 0.024, 0.05], tail: [0.03, 0.1], len: 0.5 },
  lmg:     { snap: [1.5, 0.004], thump: [0.9, 78, 0.016], gas: [0.62, 0.008, 0.015, 1400, 10500, 4200], action: [0.6, 0.028, 0.058], tail: [0.04, 0.13], len: 0.65 },
  sniper:  { snap: [1.8, 0.0045], thump: [1.1, 68, 0.022], gas: [0.7, 0.012, 0.022, 1300, 10500, 3800], action: null, tail: [0.05, 0.2], len: 0.9 },
  shotgun: { snap: [1.2, 0.004], thump: [1.15, 72, 0.024], gas: [0.85, 0.016, 0.03, 1100, 9000, 3200], action: null, tail: [0.05, 0.2], len: 0.9 },
  glock:   { snap: [0.87, 0.002], thump: [0.6, 108, 0.012], gas: [0.68, 0.011, 0.016, 1800, 9500, 4700], action: [0.49, 0.026, 0.053], tail: [0.024, 0.08], len: 0.42 },
  magnum:  { snap: [1.3, 0.003], thump: [0.85, 82, 0.018], gas: [0.8, 0.014, 0.024, 1500, 10000, 4000], action: [0.4, 0.036, 0.09], tail: [0.04, 0.15], len: 0.6 }
};

export const GUN_KINDS = [...Object.keys(GUNS).map((k) => [k, false]), ...Object.keys(QUIET).map((k) => [k, true])];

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

export function renderShot(kind, { suppressed = false, far = false, rate = 44100 } = {}) {
  if (suppressed && QUIET[kind]) return renderQuiet(QUIET[kind], far, rate);
  const g = GUNS[kind] || GUNS.rifle;
  const n = Math.ceil((g.len + (far ? 0.3 : 0)) * rate);
  const out = new Float32Array(n);

  // the report itself, all in the first tenth of a second or so
  friedlander(out, rate, g.blast[0], vary(g.blast[1], 0.1));
  knock(out, rate, g.thump[0], vary(g.thump[1], 0.06), g.thump[2]);
  const gas = new Float32Array(n), gasTau = vary(g.gas[1], 0.12), top = vary(g.gas[2], 0.1);
  for (let i = 0; i < n; i++) gas[i] = rnd() * Math.exp(-i / rate / gasTau);
  lowpass(gas, rate, (t) => g.gas[3] + (top - g.gas[3]) * Math.exp(-t / (gasTau * 0.8)));
  const snap = new Float32Array(Math.ceil(0.03 * rate)), snapTau = vary(g.crack[1], 0.15);
  for (let i = 0; i < snap.length; i++) snap[i] = rnd() * Math.exp(-i / rate / snapTau);
  highpass(snap, rate, 900); lowpass(snap, rate, () => 9000);
  for (let i = 0; i < n; i++) out[i] += gas[i] * g.gas[0] * 2.2 + (i < snap.length ? snap[i] * g.crack[0] * 1.6 : 0);
  // fade the first 0.1 ms in, so it is a crack and not a digital click
  for (let i = 0, m = Math.max(2, Math.round(rate * 0.0001)); i < m; i++) out[i] *= i / m;
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * g.drive);

  // its echoes: the ground first, then whatever stands around, each more muffled
  const dry = lowpass(out.slice(), rate, () => 2200);
  const echoes = [[0.009, 0.2], [0.023, 0.14], [0.047, 0.1], [0.11, 0.07], [0.19, 0.05], [0.31, 0.035]];
  for (const [at, gain] of echoes) {
    const d = Math.round(vary(at, 0.18) * rate), e = vary(gain, 0.25) * (far ? 1.8 : 1);
    for (let i = d; i < n; i++) out[i] += dry[i - d] * e;
  }

  // the tail: it swells for a few ms behind the report, then rolls (a slow random swell) as it darkens
  const tail = new Float32Array(n);
  let roll = 0, target = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    if (i % 2048 === 0) target = rnd() * 0.45;
    roll += (target - roll) * 0.0007;
    tail[i] = rnd() * (1 + roll) * (1 - Math.exp(-t / 0.012)) * Math.exp(-t / g.tail[1]);
  }
  lowpass(tail, rate, (t) => 220 + (g.tail[2] - 220) * Math.exp(-t / (g.tail[1] * 0.9)));
  for (let i = 0; i < n; i++) out[i] += tail[i] * g.tail[0] * (far ? 11 : 6);

  if (far) {   // the air takes the top off and rounds the attack
    lowpass(out, rate, (t) => 420 + 700 * Math.exp(-t / 0.05));
  } else if (g.action) {
    const [gain, hz, back, home] = g.action;
    clack(out, rate, vary(back, 0.1), gain, hz);
    clack(out, rate, vary(home, 0.1), gain * 0.8, hz * 0.86);
  }

  return finish(out, rate);
}
