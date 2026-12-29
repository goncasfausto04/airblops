/* ==========================================================================
 * Ambience — the zombies night's soundscape (procedural)
 * --------------------------------------------------------------------------
 * The wind, drone and occasional metal creak or bell fade together, including
 * their reverb send. The player's heartbeat stays clear indoors and when the
 * background is muted. Voices and gunfire come from the match.
 *
 * API
 *   Ambience.start()          fade in (audio must have been unlocked: Sfx.unlock)
 *   Ambience.stop()           fade out and let it go
 *   Ambience.update(dt, hurt) per frame; hurt 0..1 (1 = down) drives the heartbeat
 * ========================================================================== */
import { Sfx } from './sfx.js';

const LEVEL = 0.85, FADE_IN = 3, FADE_OUT = 1.5;
let A = null;            // the running graph: { ctx, out, heart, srcs, nextT, beatT }
let noiseBuf = null;

function noise(ctx) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

/** A gain node at `v`, into `dest`. */
function gain(v, dest) {
  const g = A.ctx.createGain(); g.gain.value = v; g.connect(dest);
  return g;
}
/** A stereo position (-1..1) for a sound in the distance, into the ambience's output. */
function placed(vol) {
  const ctx = A.ctx;
  if (!ctx.createStereoPanner) return gain(vol, A.out);
  const p = ctx.createStereoPanner(); p.pan.value = (Math.random() * 2 - 1) * 0.85; p.connect(A.out);
  return gain(vol, p);
}
const osc = (type, f) => { const o = A.ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; };

function start() {
  const bus = Sfx.bus();
  if (!bus || A) return;
  const { ctx } = bus, t = ctx.currentTime;
  const out = ctx.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(LEVEL, t + FADE_IN); out.connect(bus.outside);
  A = { ctx, out, heart: bus.out, srcs: [], nextT: 3 + Math.random() * 3, beatT: 0 };
  // Drone: detuned low saws under a breathing low-pass
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 150; lp.Q.value = 0.9;
  lp.connect(gain(0.045, out));
  [55, 55.7, 82.6].forEach((f) => { const o = osc('sawtooth', f); o.connect(lp); A.srcs.push(o); });
  const lfo = osc('sine', 0.06), lfoAmt = ctx.createGain(); lfoAmt.gain.value = 70; lfo.connect(lfoAmt); lfoAmt.connect(lp.frequency); A.srcs.push(lfo);
  // Wind: noise through a slowly sweeping band-pass, gusting
  const wind = ctx.createBufferSource(); wind.buffer = noise(ctx); wind.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.7;
  const wg = gain(0.035, out);
  wind.connect(bp); bp.connect(wg);
  const sweep = osc('sine', 0.043), sweepAmt = ctx.createGain(); sweepAmt.gain.value = 260; sweep.connect(sweepAmt); sweepAmt.connect(bp.frequency);
  const gust = osc('sine', 0.11), gustAmt = ctx.createGain(); gustAmt.gain.value = 0.022; gust.connect(gustAmt); gustAmt.connect(wg.gain);
  A.srcs.push(wind, sweep, gust);
  A.srcs.forEach((s) => s.start(t));
}

function stop() {
  if (!A) return;
  const { ctx, out, srcs } = A, t = ctx.currentTime;
  out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + FADE_OUT);
  srcs.forEach((s) => { try { s.stop(t + FADE_OUT + 0.1); } catch (e) { /* already stopped */ } });
  setTimeout(() => out.disconnect(), (FADE_OUT + 0.3) * 1000);
  A = null;
}

// ---------------------------------------------------------------------------
// Distant events
// ---------------------------------------------------------------------------
/** A long creak of strained metal (the bridge's cables, a hangar door, a wreck settling). */
function creak() {
  const { ctx } = A, t = ctx.currentTime, dur = 1.2 + Math.random() * 1.4;
  const src = ctx.createBufferSource(); src.buffer = noise(ctx);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 28;
  const f = 260 + Math.random() * 260;
  bp.frequency.setValueAtTime(f, t); bp.frequency.linearRampToValueAtTime(f * (0.6 + Math.random() * 0.3), t + dur);
  const env = placed(0);
  for (let k = 0; k < 6; k++) env.gain.setValueAtTime(k % 2 ? 0.05 : 0.22, t + dur * k / 6);   // the stick-slip judder
  env.gain.linearRampToValueAtTime(0, t + dur);
  src.connect(bp); bp.connect(env);
  src.start(t, Math.random() * 2); src.stop(t + dur + 0.05);
}

/** A church bell tolling a few times across the water. */
function bell() {
  const { ctx } = A, t0 = ctx.currentTime, n = 2 + Math.floor(Math.random() * 3), f = 98 + Math.random() * 20;
  const out = placed(0.05);
  for (let i = 0; i < n; i++) {
    const t = t0 + i * 2.6;
    [[1, 1], [2.0, 0.5], [2.4, 0.35], [3.0, 0.25], [4.2, 0.15]].forEach(([m, a]) => {
      const o = osc('sine', f * m), g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 4.5 / m + 0.6);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 5);
    });
  }
}

/** One heartbeat: lub-dub. */
function heartbeat(hurt) {
  const { ctx } = A, t0 = ctx.currentTime;
  [[0, 1], [0.17, 0.7]].forEach(([dt, a]) => {
    const t = t0 + dt, o = osc('sine', 62), g = ctx.createGain();
    o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(LEVEL * 0.32 * a * (0.5 + hurt * 0.5), t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); g.connect(A.heart); o.start(t); o.stop(t + 0.25);
  });
}

function update(dt, hurt = 0) {
  if (!A || A.ctx.state !== 'running') return;
  A.nextT -= dt;
  if (A.nextT <= 0) {
    A.nextT = 5 + Math.random() * 9;
    const r = Math.random();
    if (r < 0.2) creak();
    else if (r < 0.3 && Sfx.mapId() === 'ponte') bell();
  }
  if (hurt > 0.45) {
    A.beatT -= dt;
    if (A.beatT <= 0) { A.beatT = 60 / (68 + hurt * 50); heartbeat(hurt); }
  } else A.beatT = 0;
}

export const Ambience = { start, stop, update };
