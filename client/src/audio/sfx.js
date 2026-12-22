/* ==========================================================================
 * Sfx — procedural Web Audio
 * --------------------------------------------------------------------------
 * Every sound is synthesised from noise bursts and oscillators (the gunshots in
 * gunshots.js, played here as buffers), so no audio files are needed. Sounds with a world position are attenuated, low-passed
 * and panned relative to the listener (set every frame from the camera).
 *
 * API
 *   Sfx.unlock()                  create/resume the AudioContext (only runs after a user gesture, unless the browser allows autoplay)
 *   Sfx.play(name, opts)          opts: { pos, volume, kind, suppressed, surface, delay, important }
 *   Sfx.setListener(pos, yaw)     listener position & heading
 *   Sfx.setVolume(v)              master volume 0..1
 *   Sfx.scream(o)                 a runner's or sprinter's cry, held while wanted (o.shrill: the sprinter's): { set(pos, level) every frame, stop() } (or null)
 *   Sfx.bus()                     { ctx, out, reverb } once unlocked, else null (used by Music)
 *
 * Zombies mode adds: z_groan, z_gurgle (a bloater's), z_snarl, z_swipe, z_die, z_burst (a bloater
 * bursting), z_climb, z_rise (positional),
 * round_start, round_end, game_over, buy, deny, perk, overhaul, crate_open,
 * crate_tick, crate_ready, crate_leave, door, pu_spawn, pu_maxammo, pu_instakill,
 * pu_kaboom, pu_double, down, revive. All original, synthesised like the rest.
 * ========================================================================== */
import { Config } from '../core/config.js';
import { GUN_KINDS, renderShot } from './gunshots.js';

let ctx = null, master = null, reverbIn = null, noiseBuffer = null;
let voices = 0, lastKill = -Infinity;
const L = { x: 0, y: 1.6, z: 0, yaw: 0 };

// Each gun's level, and how much of it goes to the shared reverb (its own tail is in the sound: gunshots.js)
const SHOT = {
  rifle:   { vol: 0.53, rev: 0.12 },
  bullpup: { vol: 0.53, rev: 0.12 },
  smg:     { vol: 0.46, rev: 0.08 },
  lmg:     { vol: 0.56, rev: 0.12 },
  sniper:  { vol: 0.75, rev: 0.26 },
  shotgun: { vol: 0.70, rev: 0.20 },
  glock:   { vol: 0.44, rev: 0.075 },
  pistol:  { vol: 0.44, rev: 0.08 },
  magnum:  { vol: 0.65, rev: 0.17 }
};
const SUPPRESSED = 0.16;                  // a suppressed shot's level against its gun's
const SHOT_TAKES = 4, FAR_TAKES = 2;      // variants rendered of each gun, near and far
const takes = new Map();                  // 'rifle', 'rifle/s', 'rifle/far'... -> AudioBuffers

/** Lazily create the audio graph: master gain -> compressor -> output, plus a convolution reverb send. */
function unlock() {
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try { ctx = new Ctx(); } catch (e) { return null; }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 5;
    // (an attack slow enough to let a gunshot's snap through: at 2 ms it flattened every one)
    comp.attack.value = 0.01; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = Config.settings.volume;
    // Let ordinary transients through unchanged. Round off only the peaks that
    // escape the compressor during its attack (overlapping blasts in particular).
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = i / 2048 - 1, excess = Math.abs(x) - 0.78;
      return excess <= 0 ? x : Math.sign(x) * (0.78 + 0.16 * Math.tanh(excess / 0.16));
    });
    master.connect(comp); comp.connect(ceiling); ceiling.connect(ctx.destination);

    // Generated stereo impulse response -> airy open-air reverb
    const len = Math.floor(ctx.sampleRate * 1.9);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.8) * (i < 90 ? i / 90 : 1);
      }
    }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    const revGain = ctx.createGain(); revGain.gain.value = 0.32;
    reverbIn = ctx.createGain();
    reverbIn.connect(conv); conv.connect(revGain); revGain.connect(master);

    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuffer.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    warmShots();
  }
  // resume() is refused (and its promise may reject) until the page has had a user gesture
  if (ctx.state !== 'running' && ctx.state !== 'closed') { try { ctx.resume().catch(() => {}); } catch (e) {} }
  return ctx;
}

function setVolume(v) { if (master) master.gain.value = v; }
function bus() { return ctx ? { ctx, out: master, reverb: reverbIn } : null; }
function setListener(pos, yaw) { L.x = pos.x; L.y = pos.y; L.z = pos.z; L.yaw = yaw; }

/** Output chain for one sound: gain -> distance low-pass -> stereo pan -> master (+ reverb send). Returns the input node. */
function chain(pos, vol, rev = 0.25, space = null) {
  const g = ctx.createGain();
  let node = g;
  let outVol = vol;
  if (pos) {
    const dx = pos.x - L.x, dy = pos.y - L.y, dz = pos.z - L.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    outVol = vol / (1 + Math.pow(dist / 10, 1.4));
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.max(700, 18000 / (1 + dist * 0.09));
    if (space?.muffled) { lp.frequency.value = 780; outVol *= 0.42; }
    g.connect(lp); node = lp;
    if (ctx.createStereoPanner && dist > 0.05) {
      const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
      const pan = Math.max(-1, Math.min(1, (dx * rx + dz * rz) / dist));
      const p = ctx.createStereoPanner(); p.pan.value = pan * 0.8;
      node.connect(p); node = p;
    }
    rev = Math.min(0.9, rev + dist * 0.012);
  }
  if (space?.indoor) {
    // A short first reflection before the diffuse tail. Keep it behind the direct crack.
    const wall = ctx.createDelay(0.1), gain = ctx.createGain();
    wall.delayTime.value = 0.032; gain.gain.value = 0.23;
    node.connect(wall); wall.connect(gain); gain.connect(master);
    rev = Math.min(0.9, rev + 0.28);
    outVol *= 0.94;
  }
  g.gain.value = outVol;
  node.connect(master);
  if (rev > 0) { const s = ctx.createGain(); s.gain.value = rev; node.connect(s); s.connect(reverbIn); }
  return g;
}

/** Distance gain, low-pass cutoff, pan and reverb send for a sound at `pos` (what chain() sets once; ref: the distance it starts to fade). */
function placement(pos, vol, rev, ref = 10) {
  const dx = pos.x - L.x, dy = pos.y - L.y, dz = pos.z - L.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
  return {
    vol: vol / (1 + Math.pow(dist / ref, 1.4)),
    cut: Math.max(700, 18000 / (1 + dist * 0.09)),
    pan: dist > 0.05 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / dist)) * 0.8 : 0,
    rev: Math.min(0.9, rev + dist * 0.012)
  };
}

/**
 * A running zombie's cry, held for as long as Zombies wants it (a wail of a second or two): a hoarse
 * "aaah" (sawtooths through the formants of an open vowel, lightly rasped, with plenty of breath), its
 * pitch wavering and now and then cracking, doubled by a voice a tritone below, with a ragged gasp.
 * Kept quiet, low and dark on purpose (round 44's loud, rough, high scream was unbearable, and round
 * 45's still started too loud and too high): it slides up into its note and is low-passed at 3 kHz.
 * o.shrill: a sprinter's, a little higher.
 * Returns a handle:
 *   set(pos, level)   call every frame (level 0..1); if the calls stop (a pause), it fades out by itself
 *   stop()            fade out and free it
 */
function scream(o = {}) {
  const c = unlock();
  if (!c) return null;
  const t0 = c.currentTime, f0 = o.shrill ? 270 + Math.random() * 50 : 215 + Math.random() * 45;
  // where it is: gain -> low-pass -> pan -> master, and a reverb send
  const amp = c.createGain(); amp.gain.value = 0;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 8000;
  const pan = c.createStereoPanner ? c.createStereoPanner() : null;
  const send = c.createGain(); send.gain.value = 0.3;
  // Every automated param gets a first event now, and set() cancels only what lies after it: with no
  // event before it, Firefox starts a setTargetAtTime from the param's default (a gain of 1), so each
  // cry used to open with a burst at full volume that took half a second to fall (round 46)
  amp.gain.setValueAtTime(0, t0); lp.frequency.setValueAtTime(3000, t0); send.gain.setValueAtTime(0.3, t0);
  if (pan) pan.pan.setValueAtTime(0, t0);
  amp.connect(lp);
  const tail = pan ? (lp.connect(pan), pan) : lp;
  tail.connect(master); tail.connect(send); send.connect(reverbIn);

  // the throat: the breath gaps duck this, then a rasp
  const throat = c.createGain(); throat.gain.setValueAtTime(1, t0);
  const shaper = rasp(amp, 0.25);
  const vowel = c.createGain(); vowel.gain.value = 1;
  [[700, 5, 1], [1100, 7, 0.45], [2400, 9, 0.12]].forEach(([f, q, g]) => {
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * (0.95 + Math.random() * 0.1); bp.Q.value = q;
    const gg = c.createGain(); gg.gain.value = g * 2.2;
    throat.connect(bp); bp.connect(gg); gg.connect(vowel);
  });
  vowel.connect(shaper);

  // the voices: two close sawtooths, and the hoarse one a tritone below
  const pitch = c.createConstantSource ? c.createConstantSource() : null;
  const oscs = [[1, 0.5], [1.007, 0.42], [0.707, 0.3]].map(([mul, g]) => {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 0;
    const m = c.createGain(); m.gain.value = mul;
    if (pitch) { pitch.connect(m); m.connect(o.frequency); } else o.frequency.value = f0 * mul;
    const og = c.createGain(); og.gain.value = g;
    o.connect(og); og.connect(throat);
    return { o, mul };
  });
  if (pitch) {   // it slides up into its note, no overshoot
    pitch.offset.setValueAtTime(f0 * 0.78, t0);
    pitch.offset.setTargetAtTime(f0, t0, 0.25);
  }
  // wobble: a vibrato, and a rough tremor from filtered noise, on every voice's pitch
  const vib = c.createOscillator(); vib.frequency.value = 5.2 + Math.random() * 2.2;
  const vibDepth = c.createGain(); vibDepth.gain.value = f0 * 0.028;
  const jit = c.createBufferSource(); jit.buffer = noiseBuffer; jit.loop = true;
  const jitLp = c.createBiquadFilter(); jitLp.type = 'lowpass'; jitLp.frequency.value = 24;
  const jitDepth = c.createGain(); jitDepth.gain.value = f0 * 1.1;
  vib.connect(vibDepth); jit.connect(jitLp); jitLp.connect(jitDepth);
  oscs.forEach(({ o, mul }) => {
    const v = c.createGain(); v.gain.value = mul; vibDepth.connect(v); jitDepth.connect(v); v.connect(o.frequency);
  });
  // breath over the voice, and a little more air on the rasp
  const air = c.createBufferSource(); air.buffer = noiseBuffer; air.loop = true;
  const airBp = c.createBiquadFilter(); airBp.type = 'bandpass'; airBp.frequency.value = 2300; airBp.Q.value = 0.9;
  const airG = c.createGain(); airG.gain.value = 0.16;
  air.connect(airBp); airBp.connect(airG); airG.connect(amp);

  const srcs = [...oscs.map((v) => v.o), vib, jit, air, ...(pitch ? [pitch] : [])];
  srcs.forEach((s) => s.start(t0, s.buffer ? Math.random() * 1.5 : undefined));
  voices++;

  let nextBend = t0 + 0.6, nextGasp = t0 + 1.6 + Math.random() * 2.5, done = false;
  const after = (at) => Math.max(at, t0 + 1e-3);   // never cancel the first events (see above)
  const ramp = (param, v, at, tc) => { param.cancelScheduledValues(after(at)); param.setTargetAtTime(v, at, tc); };
  return {
    set(pos, level = 1, now = c.currentTime) {   // (a time ahead lets tools/audio/render.mjs play frames offline)
      if (done) return;
      const p = placement(pos, 0.16 * level, 0.4);
      // to its level now, then to nothing unless the next frame says otherwise
      amp.gain.cancelScheduledValues(after(now));
      amp.gain.setTargetAtTime(p.vol, now, 0.12);
      amp.gain.setTargetAtTime(0, now + 0.3, 0.12);
      ramp(lp.frequency, Math.min(3000, p.cut), now, 0.05);
      if (pan) ramp(pan.pan, p.pan, now, 0.05);
      ramp(send.gain, p.rev, now, 0.1);
      if (pitch && now >= nextBend) {   // the pitch wanders, now and then cracking up
        const crack = Math.random() < 0.12;
        ramp(pitch.offset, f0 * (crack ? 1.12 + Math.random() * 0.06 : 0.92 + Math.random() * 0.14), now, crack ? 0.08 : 0.3);
        nextBend = now + (crack ? 0.18 : 0.35 + Math.random() * 0.5);
      }
      if (now >= nextGasp) {   // a ragged gasp: the voice chokes off, a rasping inhale, and back
        throat.gain.cancelScheduledValues(after(now));
        throat.gain.setTargetAtTime(0.04, now, 0.03);
        throat.gain.setTargetAtTime(1, now + 0.24, 0.05);
        noise(amp, now + 0.02, 0.22, { type: 'bandpass', freq: 700, freqEnd: 1800, q: 2.4, vol: 0.6, attack: 0.08 });
        if (pitch) { pitch.offset.cancelScheduledValues(after(now + 0.24)); pitch.offset.setValueAtTime(f0 * 0.8, now + 0.24); pitch.offset.setTargetAtTime(f0, now + 0.24, 0.2); }
        nextBend = now + 0.5;
        nextGasp = now + 3.2 + Math.random() * 2.6;
      }
    },
    stop() {
      if (done) return;
      done = true;
      const now = c.currentTime;
      amp.gain.cancelScheduledValues(after(now));
      amp.gain.setTargetAtTime(0, now, 0.08);
      srcs.forEach((s) => s.stop(now + 0.6));
      srcs[0].onended = () => { voices--; amp.disconnect(); tail.disconnect(); send.disconnect(); };
    }
  };
}

/** Filtered white-noise burst with an exponential decay envelope. */
function noise(dest, t, dur, o = {}) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = o.type || 'lowpass';
  f.frequency.setValueAtTime(o.freq || 2000, t);
  if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t + dur);
  f.Q.value = o.q || 0.7;
  const g = ctx.createGain();
  const a = o.attack || 0.0015;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.vol ?? 1, t + a);
  g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  voices++; src.onended = () => { voices--; };
}

/** Oscillator sweep with an exponential decay envelope. */
function tone(dest, t, dur, o = {}) {
  const osc = ctx.createOscillator();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.f0 || 440, t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.vol ?? 0.5, t + (o.attack || 0.002));
  g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
  osc.connect(g); g.connect(dest);
  osc.start(t); osc.stop(t + dur + 0.05);
  voices++; osc.onended = () => { voices--; };
}

/** One more take of a gun's report, rendered and kept. */
function addTake(kind, sup, far) {
  const key = kind + (sup ? '/s' : '') + (far ? '/far' : '');
  const data = renderShot(kind, { suppressed: sup, far, rate: ctx.sampleRate });
  const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
  buf.getChannelData(0).set(data);
  if (!takes.has(key)) takes.set(key, []);
  takes.get(key).push(buf);
  return takes.get(key);
}

/** Render every gun's takes a few ms at a time, while the menu is up (a shot fired before its turn renders its own first take). */
function warmShots() {
  const jobs = [];
  for (let i = 0; i < SHOT_TAKES; i++) for (const [kind, sup] of GUN_KINDS) {
    jobs.push([kind, sup, false]);
    if (i < FAR_TAKES) jobs.push([kind, sup, true]);
  }
  const next = () => { const j = jobs.shift(); if (j) { addTake(...j); setTimeout(next, 15); } };
  setTimeout(next, 200);
}

/** Play one take of a gun's report, never the same twice running, at a slightly different speed. */
function report(dest, t, kind, sup, far, vol) {
  const list = takes.get(kind + (sup ? '/s' : '') + (far ? '/far' : '')) || addTake(kind, sup, far);
  const i = list.length > 1 ? ((list.last ?? -1) + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length : 0;
  list.last = i;
  const src = ctx.createBufferSource(); src.buffer = list[i];
  src.playbackRate.value = 0.97 + Math.random() * 0.06;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(g); g.connect(dest);
  src.start(t);
  voices++; src.onended = () => { voices--; };
}

/** A gun part striking home: a dull knock, a broad metallic tick and two short modes over it. */
function clack(dest, t, freq, vol = 0.8) {
  noise(dest, t, 0.03, { type: 'bandpass', freq, q: 1.1, vol: vol * 0.9 });
  tone(dest, t, 0.035, { type: 'sine', f0: 190, f1: 120, vol: vol * 0.45 });
  tone(dest, t, 0.03, { type: 'sine', f0: freq * 1.13, f1: freq * 1.1, vol: vol * 0.13 });
  tone(dest, t, 0.02, { type: 'sine', f0: freq * 1.87, f1: freq * 1.84, vol: vol * 0.08 });
}

function click(dest, t, freq, vol = 0.3, dur = 0.03) {
  noise(dest, t, dur, { type: 'bandpass', freq, q: 3.5, vol });
}

/** Throaty moan: a wobbling sawtooth through a moving vocal formant, plus breath. */
function growl(dest, t, dur, o) {
  const osc = ctx.createOscillator(); osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(o.f0, t);
  osc.frequency.linearRampToValueAtTime(o.f1 ?? o.f0 * 0.8, t + dur);
  const lfo = ctx.createOscillator(); lfo.frequency.value = o.wobble ?? 6 + Math.random() * 4;
  const depth = ctx.createGain(); depth.gain.value = o.f0 * 0.09;
  lfo.connect(depth); depth.connect(osc.frequency);
  const form = ctx.createBiquadFilter(); form.type = 'bandpass'; form.Q.value = 3.2;
  form.frequency.setValueAtTime(o.formant, t);
  form.frequency.linearRampToValueAtTime(o.formant2 ?? o.formant * 0.7, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.vol ?? 0.8, t + Math.min(0.12, dur * 0.25));
  g.gain.setValueAtTime(o.vol ?? 0.8, t + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
  osc.connect(form); form.connect(g); g.connect(dest);
  osc.start(t); lfo.start(t); osc.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  voices++; osc.onended = () => { voices--; };
  noise(dest, t, dur * 0.9, { type: 'bandpass', freq: o.formant * 1.6, q: 1.2, vol: (o.vol ?? 0.8) * 0.35, attack: dur * 0.3 });
}

/** A wave shaper that clips into `dest` (a scream's rasp); amount 0..1. */
function rasp(dest, amount = 0.6) {
  const k = 4 + amount * 60, n = 1024, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); }
  const ws = ctx.createWaveShaper(); ws.curve = curve; ws.oversample = '2x';
  const g = ctx.createGain(); g.gain.value = 0.55;
  ws.connect(g); g.connect(dest);
  return ws;
}

/**
 * A horror stinger (the power-ups): a low impact, a dissonant cluster of strings swelling in, a
 * high wail sliding down and a breathy choir moan. `root` is in semitones from A4.
 */
function dread(dest, t, o = {}) {
  const root = o.root ?? -21, hz = (semi) => 440 * Math.pow(2, semi / 12);
  tone(dest, t, 1.8, { type: 'sine', f0: 66, f1: 24, vol: 1.1 });
  noise(dest, t, 0.4, { type: 'lowpass', freq: 800, freqEnd: 110, vol: 0.6 });
  [0, 1, 6, 11, 13].forEach((s, i) => tone(dest, t + 0.03 * i, 2.2, { type: 'sawtooth', f0: hz(root + s) * (1 + (Math.random() - 0.5) * 0.006), vol: 0.04, attack: 0.45 }));
  tone(dest, t + 0.15, 1.5, { type: 'sine', f0: hz(root + 43), f1: hz(root + 30), vol: 0.07, attack: 0.25 });
  growl(dest, t + 0.08, 1.7, { f0: hz(root + 24), f1: hz(root + 22), formant: 1100, formant2: 650, wobble: 4.5, vol: 0.2 });
}

/** A short melodic line: [[semitones from A4, start beat, length beats], ...]. */
function melody(dest, t, notes, beat, o = {}) {
  notes.forEach(([semi, at, len]) => tone(dest, t + at * beat, len * beat, { type: o.type || 'triangle', f0: 440 * Math.pow(2, semi / 12), vol: o.vol ?? 0.5, attack: o.attack || 0.004 }));
}

// Sole contact, material resonance and the following scuff share the same strike.
const CONTACT = {
  concrete: { grit: 1250, body: 125, level: 1 },
  wood: { grit: 790, body: 168, level: 0.95, ring: 320 },
  metal: { grit: 2050, body: 138, level: 0.9, ring: 870 },
  glass: { grit: 2400, body: 145, level: 0.8, ring: 1640 },
  fabric: { grit: 520, body: 94, level: 0.65 }
};

function contact(t, pos, opts, land) {
  const mat = CONTACT[opts.surface] || CONTACT.concrete;
  const out = chain(pos, (opts.volume ?? (land ? 0.22 : 0.16)) * mat.level, 0.05);
  const k = 0.91 + Math.random() * 0.18;
  if (!opts.crawl) {
    tone(out, t, land ? 0.13 : 0.065, { f0: mat.body * k * (land ? 0.72 : 1), f1: 48, vol: land ? 0.65 : 0.48 });
    if (mat.ring) tone(out, t, land ? 0.23 : 0.14, { f0: mat.ring * k, vol: land ? 0.21 : 0.13 });
  }
  noise(out, t, opts.crawl ? 0.26 : land ? 0.15 : 0.085, { type: 'bandpass', freq: mat.grit * k, q: 1, vol: 0.86, attack: opts.crawl ? 0.04 : 0.002 });
  if (land || opts.crawl) noise(out, t + 0.04, 0.14, { freq: mat.grit * 1.4, vol: 0.42 });
}

function play(type, opts = {}) {
  const c = unlock();
  if (!c) return;
  if (voices > 90 && !opts.important) return;
  const t = c.currentTime + (opts.delay || 0);
  const pos = opts.pos || null;

  switch (type) {
    case 'shot': {
      if (opts.kind === 'ion') {   // the Zephyr: a falling zap and a crackle, a thump, the fan winding back up
        const out = chain(pos, (opts.volume ?? 1) * 0.5, pos ? 0.3 : 0.25, opts), j = 0.94 + Math.random() * 0.12;
        tone(out, t, 0.24, { type: 'sawtooth', f0: 1500 * j, f1: 170, vol: 0.32 });
        tone(out, t, 0.13, { type: 'sine', f0: 2400 * j, f1: 640, vol: 0.34 });
        noise(out, t, 0.16, { type: 'bandpass', freq: 3200, freqEnd: 900, q: 2.2, vol: 0.55 });
        tone(out, t, 0.16, { type: 'sine', f0: 130, f1: 46, vol: 0.85 });
        tone(out, t + 0.09, 0.2, { type: 'triangle', f0: 520, f1: 1750, vol: 0.07, attack: 0.08 });
        break;
      }
      const kind = SHOT[opts.kind] ? opts.kind : 'rifle', p = SHOT[kind];
      const sup = !!opts.suppressed && GUN_KINDS.some(([k, s]) => s && k === kind);
      const out = chain(pos, (opts.volume ?? 1) * p.vol * (sup ? SUPPRESSED : 1), sup ? 0.05 : p.rev, opts);
      // with distance the near take gives way to the far one: from 12 m, all of it by 60 m
      const d = pos ? Math.hypot(pos.x - L.x, pos.y - L.y, pos.z - L.z) : 0;
      const k = Math.max(0, Math.min(1, (d - 12) / 48));
      if (k < 1) report(out, t, kind, sup, false, 1 - k);
      if (k > 0) report(out, t, kind, sup, true, k);
      break;
    }
    case 'footstep': case 'land': contact(t, pos, opts, type === 'land'); break;
    case 'explosion': {
      const out = chain(pos, 0.83, 0.65);
      noise(out, t, 1.4, { type: 'lowpass', freq: 1400, freqEnd: 120, vol: 1.0 });
      tone(out, t, 0.7, { type: 'sine', f0: 72, f1: 22, vol: 1.05 });
      noise(out, t + 0.03, 0.35, { type: 'highpass', freq: 2200, vol: 0.35 });
      for (let i = 0; i < 5; i++) click(out, t + 0.15 + Math.random() * 0.6, 1800 + Math.random() * 2500, 0.18, 0.04);
      break;
    }
    // Handling: steel parts, so low broad knocks (clack) and dull scrapes rather than bright clicks
    case 'mag_out': { const out = chain(pos, 0.23, 0.05); clack(out, t, 1300, 0.7); noise(out, t + 0.03, 0.1, { type: 'bandpass', freq: 900, freqEnd: 650, q: 1, vol: 0.4 }); break; }
    case 'mag_in': { const out = chain(pos, 0.26, 0.05); noise(out, t, 0.06, { type: 'bandpass', freq: 750, q: 1, vol: 0.45 }); clack(out, t + 0.05, 1250, 1); clack(out, t + 0.078, 1700, 0.45); break; }
    case 'charge': { const out = chain(pos, 0.26, 0.05); noise(out, t, 0.12, { type: 'bandpass', freq: 1100, freqEnd: 1700, q: 1.3, vol: 0.5 }); clack(out, t + 0.11, 1500, 0.5); clack(out, t + 0.17, 1350, 1); break; }
    case 'bolt_up': { const out = chain(pos, 0.25, 0.05); clack(out, t, 1900, 0.8); break; }
    case 'bolt_back': { const out = chain(pos, 0.25, 0.05); noise(out, t, 0.1, { type: 'bandpass', freq: 1700, freqEnd: 1000, q: 1.4, vol: 0.6 }); clack(out, t + 0.09, 1200, 0.8); break; }
    case 'bolt_fwd': { const out = chain(pos, 0.25, 0.05); noise(out, t, 0.08, { type: 'bandpass', freq: 1000, freqEnd: 1700, q: 1.4, vol: 0.6 }); clack(out, t + 0.09, 1400, 1); break; }
    case 'pump': {
      const out = chain(pos, 0.31, 0.06);
      noise(out, t, 0.08, { type: 'bandpass', freq: 950, freqEnd: 600, q: 1.3, vol: 0.8 }); clack(out, t + 0.08, 1000, 1);
      noise(out, t + 0.16, 0.08, { type: 'bandpass', freq: 650, freqEnd: 1050, q: 1.3, vol: 0.8 }); clack(out, t + 0.24, 1250, 1.1);
      break;
    }
    case 'shell_in': { const out = chain(pos, 0.23, 0.04); noise(out, t, 0.05, { type: 'bandpass', freq: 750, q: 1.3, vol: 0.6 }); clack(out, t + 0.05, 1300, 0.7); break; }
    case 'slide_rel': { const out = chain(pos, 0.25, 0.05); noise(out, t, 0.04, { type: 'bandpass', freq: 1500, q: 1.3, vol: 0.4 }); clack(out, t + 0.025, 1600, 1); break; }
    case 'dry': { const out = chain(null, 0.3, 0); click(out, t, 3400, 0.9, 0.02); break; }
    case 'switch': { const out = chain(null, 0.28, 0.02); noise(out, t, 0.12, { type: 'bandpass', freq: 900, q: 0.9, vol: 0.4 }); click(out, t + 0.1, 2600, 0.6); break; }
    case 'shell_drop': {
      const out = chain(pos, 0.12, 0.05);
      const f = 4200 + Math.random() * 1800;
      tone(out, t, 0.06, { type: 'triangle', f0: f, f1: f * 0.92, vol: 0.5 });
      tone(out, t + 0.07 + Math.random() * 0.04, 0.05, { type: 'triangle', f0: f * 1.1, f1: f, vol: 0.3 });
      break;
    }
    case 'hit': {
      const out = chain(null, 0.32, 0);
      tone(out, t, 0.05, { type: 'sine', f0: 1500, f1: 720, vol: 0.9 });
      noise(out, t, 0.04, { type: 'bandpass', freq: 600, q: 1, vol: 0.4 });
      break;
    }
    case 'headshot': {
      const out = chain(null, 0.34, 0.05);
      tone(out, t, 0.05, { type: 'sine', f0: 2150, f1: 900, vol: 0.9 });
      tone(out, t + 0.012, 0.16, { type: 'triangle', f0: 3300, vol: 0.55 });
      break;
    }
    case 'kill': {
      // A chain of bloater kills should give one confirmation.
      if (t - lastKill < 0.1) break;
      lastKill = t;
      const out = chain(null, 0.36, 0.08);
      tone(out, t, 0.06, { type: 'sine', f0: 1500, f1: 700, vol: 0.9 });
      tone(out, t + 0.02, 0.2, { type: 'triangle', f0: 2750, vol: 0.5 });
      tone(out, t + 0.07, 0.14, { type: 'triangle', f0: 3650, vol: 0.19 });
      break;
    }
    case 'hurt': {
      const out = chain(null, 0.5, 0.05);
      tone(out, t, 0.14, { type: 'sine', f0: 110, f1: 45, vol: 1.0 });
      noise(out, t, 0.1, { type: 'lowpass', freq: 700, vol: 0.6 });
      break;
    }
    case 'whiz': {
      const out = chain(pos, 0.42, 0.02);
      noise(out, t, 0.16, { type: 'bandpass', freq: 4200, freqEnd: 900, q: 4, vol: 0.9, attack: 0.03 });
      break;
    }
    case 'impact': {
      const out = chain(pos, opts.volume ?? 0.22, 0.05);
      const surf = opts.surface || 'concrete';
      if (surf === 'metal') {
        tone(out, t, 0.12, { type: 'triangle', f0: 2600 + Math.random() * 1600, f1: 1800, vol: 0.5 });
        click(out, t, 3800, 0.6);
      } else if (surf === 'wood') {
        noise(out, t, 0.06, { type: 'bandpass', freq: 900, q: 1.4, vol: 0.9 });
      } else if (surf === 'glass') {
        for (let i = 0; i < 4; i++) tone(out, t + i * 0.02, 0.08, { type: 'sine', f0: 3500 + Math.random() * 3000, vol: 0.25 });
      } else if (surf === 'fabric') {
        noise(out, t, 0.095, { freq: 720, vol: 0.82 });
        noise(out, t + 0.012, 0.09, { type: 'bandpass', freq: 1900, vol: 0.23 });
      } else if (surf === 'flesh') {
        noise(out, t, 0.06, { type: 'lowpass', freq: 600, vol: 0.9 });
      } else {
        noise(out, t, 0.07, { type: 'bandpass', freq: 1700, q: 0.9, vol: 0.9 });
      }
      // Splinters and stone chips settle after the initial strike.
      if (surf === 'wood' || surf === 'concrete') {
        const f = surf === 'wood' ? 740 : 2100;
        for (let i = 0; i < 3; i++) noise(out, t + 0.045 + i * 0.049 + Math.random() * 0.03, 0.046,
          { type: 'bandpass', freq: f * (0.8 + Math.random() * 0.6), q: 1.8, vol: 0.32 / (i + 1) });
      }
      if (surf === 'metal' && opts.ricochet && Math.random() < 0.35) tone(out, t + 0.02, 0.28, { type: 'sine', f0: 3200, f1: 1100, vol: 0.18 });
      break;
    }
    case 'knife_slash': { const out = chain(null, 0.35, 0.04); noise(out, t, 0.2, { type: 'bandpass', freq: 600, freqEnd: 3200, q: 1.6, vol: 0.8, attack: 0.04 }); break; }
    case 'knife_hit': { const out = chain(null, 0.45, 0.04); noise(out, t, 0.08, { type: 'lowpass', freq: 900, vol: 0.9 }); tone(out, t, 0.08, { type: 'sine', f0: 160, f1: 60, vol: 0.7 }); break; }
    case 'knife_inspect': {   // the blade turning in the hand: a soft scrape and a faint ring
      const out = chain(null, 0.22, 0.05);
      noise(out, t + 0.12, 0.3, { type: 'bandpass', freq: 2600, freqEnd: 4200, q: 2.5, vol: 0.35, attack: 0.08 });
      tone(out, t + 0.16, 0.5, { type: 'sine', f0: 3100, vol: 0.06 });
      break;
    }
    case 'nade_pin': { const out = chain(null, 0.3, 0.03); click(out, t, 4200, 0.8); tone(out, t + 0.02, 0.08, { type: 'triangle', f0: 5400, vol: 0.2 }); break; }
    case 'nade_bounce': { const out = chain(pos, 0.3, 0.05); tone(out, t, 0.08, { type: 'triangle', f0: 1700 + Math.random() * 500, f1: 1200, vol: 0.6 }); click(out, t, 1400, 0.5); break; }
    case 'slide': { const out = chain(null, 0.2, 0.02); noise(out, t, 0.42, { type: 'bandpass', freq: 700, freqEnd: 350, q: 0.8, vol: 0.8, attack: 0.03 }); break; }
    case 'jump': { const out = chain(null, 0.12, 0.01); noise(out, t, 0.08, { type: 'bandpass', freq: 600, q: 1, vol: 0.6 }); break; }
    case 'streak': {
      const out = chain(null, 0.22, 0.15);
      [660, 880, 1320].forEach((f, i) => tone(out, t + i * 0.09, 0.22, { type: 'triangle', f0: f, vol: 0.6 }));
      break;
    }
    case 'jet': {
      const out = chain(null, 0.55, 0.4);
      noise(out, t, 3.4, { type: 'lowpass', freq: 220, freqEnd: 1400, vol: 1.0, attack: 1.4 });
      noise(out, t + 1.2, 2.2, { type: 'bandpass', freq: 900, freqEnd: 260, q: 0.6, vol: 0.7, attack: 0.4 });
      break;
    }
    case 'glass': {
      const out = chain(pos, opts.volume ?? 0.75, 0.35);
      noise(out, t, 0.32, { type: 'highpass', freq: 2600, vol: 0.7 });
      noise(out, t, 0.12, { type: 'bandpass', freq: 1400, q: 0.8, vol: 0.5 });
      for (let i = 0; i < 9; i++) tone(out, t + 0.03 + Math.random() * 0.55, 0.09 + Math.random() * 0.1, { type: 'sine', f0: 2600 + Math.random() * 4200, vol: 0.12 + Math.random() * 0.1 });
      break;
    }
    case 'shuriken': {
      const out = chain(pos, opts.volume ?? 0.4, 0.05);
      noise(out, t, 0.22, { type: 'bandpass', freq: 2200, freqEnd: 700, q: 2.5, vol: 0.8, attack: 0.02 });
      tone(out, t, 0.05, { type: 'triangle', f0: 3600, vol: 0.12 });
      break;
    }
    case 'shuriken_hit': {
      const out = chain(pos, opts.volume ?? 0.45, 0.08);
      click(out, t, 3800, 0.9, 0.025);
      tone(out, t, 0.18, { type: 'triangle', f0: 2100, f1: 1900, vol: 0.25 });
      break;
    }
    case 'ui': { const out = chain(null, 0.18, 0); tone(out, t, 0.05, { type: 'triangle', f0: 1400, vol: 0.6 }); break; }

    // ---- Zombies ----
    case 'z_groan': {
      const out = chain(pos, opts.volume ?? 0.55, 0.3);
      const f = 62 + Math.random() * 48, d = 0.8 + Math.random() * 0.7;
      growl(out, t, d, { f0: f, f1: f * (0.7 + Math.random() * 0.2), formant: 420 + Math.random() * 380, vol: 0.8 });
      break;
    }
    case 'z_gurgle': {   // a bloater: a low wet growl with bubbles rising through it
      const out = chain(pos, opts.volume ?? 0.45, 0.3);
      const f = 44 + Math.random() * 16, d = 1.1 + Math.random() * 0.6;
      growl(out, t, d, { f0: f, f1: f * 0.75, formant: 300 + Math.random() * 120, formant2: 180, wobble: 9, vol: 0.85 });
      for (let i = 0; i < 7; i++) {
        const at = t + 0.1 + Math.random() * d * 0.85, b = 160 + Math.random() * 220;
        tone(out, at, 0.06 + Math.random() * 0.05, { type: 'sine', f0: b, f1: b * 2.2, vol: 0.32 });
      }
      break;
    }
    case 'z_snarl': {
      const out = chain(pos, opts.volume ?? 0.6, 0.2);
      const f = 120 + Math.random() * 60;
      growl(out, t, 0.42, { f0: f, f1: f * 0.6, formant: 900 + Math.random() * 400, formant2: 520, wobble: 14, vol: 0.9 });
      break;
    }
    case 'z_swipe': {
      const out = chain(pos, opts.volume ?? 0.45, 0.05);
      noise(out, t, 0.18, { type: 'bandpass', freq: 500, freqEnd: 2600, q: 1.4, vol: 0.9, attack: 0.05 });
      break;
    }
    case 'z_die': {
      const out = chain(pos, opts.volume ?? 0.55, 0.25);
      growl(out, t, 0.7, { f0: 105, f1: 42, formant: 600, formant2: 260, vol: 0.8 });
      tone(out, t + 0.45, 0.25, { type: 'sine', f0: 85, f1: 40, vol: 0.8 });
      noise(out, t + 0.45, 0.18, { type: 'lowpass', freq: 500, vol: 0.6 });
      break;
    }
    case 'z_burst': {   // a bloater bursting: a wet thump, a squelch tearing down, splatter raining after
      const out = chain(pos, opts.volume ?? 0.5, 0.45);
      tone(out, t, 0.45, { type: 'sine', f0: 95, f1: 28, vol: 1.0 });
      noise(out, t, 0.6, { type: 'lowpass', freq: 900, freqEnd: 110, vol: 1.0 });
      noise(out, t + 0.01, 0.38, { type: 'bandpass', freq: 1300, freqEnd: 260, q: 2.6, vol: 0.9 });
      growl(out, t + 0.02, 0.5, { f0: 70, f1: 30, formant: 520, formant2: 160, wobble: 18, vol: 0.55 });
      for (let i = 0; i < 14; i++) {
        const at = t + 0.12 + Math.random() * 0.9;
        noise(out, at, 0.05 + Math.random() * 0.06, { type: 'bandpass', freq: 500 + Math.random() * 1400, q: 2.2, vol: 0.3 + Math.random() * 0.25 });
      }
      for (let i = 0; i < 5; i++) { const at = t + 0.3 + Math.random() * 0.8, b = 120 + Math.random() * 160; tone(out, at, 0.08, { type: 'sine', f0: b, f1: b * 2, vol: 0.25 }); }
      break;
    }
    case 'z_climb': {
      // Fingers catch, drag along the lip, then the body pulls against it.
      const out = chain(pos, opts.volume ?? 0.31, 0.14);
      const pull = t + 0.22 + Math.random() * 0.14;
      noise(out, t, 0.12, { freq: 1450, vol: 0.65, attack: 0.008 });
      noise(out, t + 0.035, 0.45, { type: 'bandpass', freq: 1350 + Math.random() * 350, freqEnd: 420, q: 1.4, vol: 0.85, attack: 0.1 });
      noise(out, pull, 0.28, { freq: 700, freqEnd: 240, vol: 0.85, attack: 0.025 });
      tone(out, pull, 0.16, { f0: 125 + Math.random() * 30, f1: 55, vol: 0.43, attack: 0.012 });
      break;
    }
    case 'z_rise': {
      // Earth shifts, then a short hollow intake of breath.
      const out = chain(pos, opts.volume ?? 0.33, 0.2);
      noise(out, t, 0.85, { freq: 480, freqEnd: 160, vol: 1, attack: 0.13 });
      for (let i = 0; i < 3; i++) noise(out, t + 0.08 + Math.random() * 0.32, 0.09, { freq: 1200, vol: 0.48 });
      noise(out, t + 0.36, 0.72, { type: 'bandpass', freq: 390, freqEnd: 1050, q: 1.8, vol: 1.2, attack: 0.26 });
      break;
    }
    case 'round_start': {
      const out = chain(null, 0.5, 0.6);
      tone(out, t, 3.4, { type: 'sine', f0: 55, f1: 52, vol: 0.9, attack: 1.2 });
      [-24, -21, -18, -13].forEach((s2, i) => tone(out, t + 0.3 + i * 0.05, 2.8, { type: 'sawtooth', f0: 440 * Math.pow(2, s2 / 12), vol: 0.07, attack: 0.9 }));
      [0, 0.55, 1.1].forEach((at, i) => {
        tone(out, t + at, 0.6, { type: 'sine', f0: 98 - i * 6, f1: 48, vol: 1.0 });
        noise(out, t + at, 0.3, { type: 'lowpass', freq: 600, vol: 0.5 });
      });
      tone(out, t + 1.7, 1.8, { type: 'triangle', f0: 440 * Math.pow(2, 3 / 12), vol: 0.22, attack: 0.02 });
      tone(out, t + 1.7, 1.8, { type: 'sine', f0: 440 * Math.pow(2, 2 / 12), vol: 0.16, attack: 0.02 });
      break;
    }
    case 'round_end': {
      const out = chain(null, 0.42, 0.6);
      melody(out, t, [[7, 0, 1.4], [3, 0.5, 1.4], [0, 1, 1.6], [-5, 1.5, 2.5]], 0.36, { vol: 0.45 });
      tone(out, t, 2.2, { type: 'sine', f0: 110, vol: 0.35, attack: 0.3 });
      break;
    }
    case 'game_over': {
      const out = chain(null, 0.5, 0.7);
      tone(out, t, 4, { type: 'sine', f0: 49, f1: 41, vol: 1.0, attack: 0.6 });
      melody(out, t + 0.3, [[0, 0, 2], [-2, 1, 2], [-4, 2, 2], [-9, 3, 4]], 0.5, { vol: 0.35, type: 'sine' });
      break;
    }
    case 'buy': {
      const out = chain(null, 0.4, 0.12);
      click(out, t, 2400, 0.6);
      tone(out, t + 0.03, 0.14, { type: 'triangle', f0: 1568, vol: 0.5 });
      tone(out, t + 0.11, 0.3, { type: 'triangle', f0: 2093, vol: 0.5 });
      for (let i = 0; i < 4; i++) tone(out, t + 0.16 + i * 0.05, 0.08, { type: 'sine', f0: 3800 + Math.random() * 1500, vol: 0.12 });
      break;
    }
    case 'deny': {
      const out = chain(null, 0.3, 0.02);
      tone(out, t, 0.2, { type: 'square', f0: 120, vol: 0.35 });
      tone(out, t + 0.22, 0.2, { type: 'square', f0: 100, vol: 0.35 });
      break;
    }
    case 'perk': {
      const out = chain(null, 0.42, 0.2);
      for (let i = 0; i < 3; i++) tone(out, t + i * 0.22, 0.16, { type: 'sine', f0: 230 - i * 15, f1: 110, vol: 0.7 });
      click(out, t + 0.75, 4200, 0.5);
      melody(out, t + 0.85, [[3, 0, 1], [7, 1, 1], [10, 2, 1], [15, 3, 3]], 0.11, { vol: 0.35 });
      break;
    }
    case 'overhaul': {
      const out = chain(pos, 0.5, 0.3);
      tone(out, t, 2.8, { type: 'sawtooth', f0: 70, f1: 210, vol: 0.12, attack: 0.5 });
      for (let i = 0; i < 7; i++) { const at = t + 0.3 + i * 0.38; tone(out, at, 0.15, { type: 'triangle', f0: 900 + Math.random() * 300, f1: 600, vol: 0.35 }); click(out, at, 3000, 0.6); }
      tone(out, t + 3.0, 0.8, { type: 'triangle', f0: 1318, vol: 0.4 });
      break;
    }
    case 'crate_open': {
      const out = chain(pos, 0.5, 0.3);
      noise(out, t, 0.5, { type: 'bandpass', freq: 380, freqEnd: 700, q: 6, vol: 0.6, attack: 0.1 });
      for (let i = 0; i < 10; i++) tone(out, t + 0.2 + i * 0.05, 0.25, { type: 'sine', f0: 1200 + i * 180, vol: 0.12 });
      break;
    }
    case 'crate_tick': {
      const out = chain(pos, 0.3, 0.25);
      const scale = [0, 3, 5, 7, 10, 12, 15];
      tone(out, t, 0.22, { type: 'triangle', f0: 880 * Math.pow(2, scale[Math.floor(Math.random() * scale.length)] / 12), vol: 0.45, attack: 0.002 });
      break;
    }
    case 'crate_ready': {
      const out = chain(pos, 0.45, 0.4);
      [0, 4, 7, 12].forEach((s2, i) => tone(out, t + i * 0.04, 0.9, { type: 'triangle', f0: 660 * Math.pow(2, s2 / 12), vol: 0.3 }));
      break;
    }
    case 'crate_leave': {
      const out = chain(pos, 0.6, 0.4);
      [0, 0.45, 0.9].forEach((at) => tone(out, t + at, 0.35, { type: 'square', f0: 620, f1: 410, vol: 0.18 }));
      noise(out, t + 0.4, 2.6, { type: 'bandpass', freq: 200, freqEnd: 1800, q: 0.7, vol: 0.9, attack: 1.0 });
      break;
    }
    case 'door': {
      const out = chain(pos, 0.6, 0.3);
      for (let i = 0; i < 6; i++) { const at = t + i * 0.09 + Math.random() * 0.04; noise(out, at, 0.12, { type: 'bandpass', freq: 500 + Math.random() * 900, q: 1, vol: 0.7 }); click(out, at, 2400, 0.4); }
      tone(out, t + 0.5, 0.3, { type: 'sine', f0: 90, f1: 45, vol: 0.8 });
      break;
    }
    case 'pu_spawn': {
      const out = chain(pos, 0.4, 0.4);
      for (let i = 0; i < 6; i++) tone(out, t + i * 0.06, 0.4, { type: 'sine', f0: 1760 + i * 220, vol: 0.12 });
      break;
    }
    case 'pu_maxammo': {   // dread, and the clank of magazines dropped in a heap
      const out = chain(null, 0.62, 0.7);
      dread(out, t, { root: -21 });
      [0.12, 0.24, 0.33, 0.47].forEach((at) => { click(out, t + at, 2200 + Math.random() * 900, 0.7); tone(out, t + at, 0.18, { type: 'triangle', f0: 900 + Math.random() * 300, f1: 600, vol: 0.12 }); });
      break;
    }
    case 'pu_instakill': {   // dread, and a bone-dry rattle under a shriek that falls away
      const out = chain(null, 0.66, 0.75);
      dread(out, t, { root: -23 });
      for (let i = 0; i < 9; i++) click(out, t + 0.1 + i * 0.045 + Math.random() * 0.02, 1100 + Math.random() * 700, 0.45, 0.025);
      tone(out, t + 0.05, 1.1, { type: 'sawtooth', f0: 1900, f1: 380, vol: 0.06 });
      break;
    }
    case 'pu_kaboom': {
      const out = chain(null, 0.66, 0.8);
      dread(out, t + 0.05, { root: -24 });
      noise(out, t, 2.6, { type: 'lowpass', freq: 1800, freqEnd: 70, vol: 1.0 });
      tone(out, t, 1.6, { type: 'sine', f0: 60, f1: 26, vol: 0.86 });
      noise(out, t + 0.1, 0.6, { type: 'highpass', freq: 2500, vol: 0.4 });
      for (let i = 0; i < 9; i++) click(out, t + 0.2 + Math.random() * 1.5, 1200 + Math.random() * 3000, 0.25, 0.05);
      break;
    }
    case 'pu_double': {   // dread, and two cracked bells a semitone apart
      const out = chain(null, 0.6, 0.75);
      dread(out, t, { root: -19 });
      [[0.05, 1661], [0.3, 1760]].forEach(([at, f]) => { tone(out, t + at, 1.3, { type: 'triangle', f0: f, vol: 0.22 }); tone(out, t + at, 1.1, { type: 'sine', f0: f * 2.76, vol: 0.06 }); });
      break;
    }
    case 'down': {
      const out = chain(null, 0.6, 0.2);
      [0, 0.32, 0.9, 1.22].forEach((at, i) => tone(out, t + at, 0.16, { type: 'sine', f0: i % 2 ? 50 : 62, f1: 35, vol: 1.0 }));
      noise(out, t, 0.8, { type: 'lowpass', freq: 300, vol: 0.4, attack: 0.2 });
      break;
    }
    case 'revive': {
      const out = chain(null, 0.45, 0.3);
      melody(out, t, [[-5, 0, 1], [0, 1, 1], [4, 2, 1], [7, 3, 3]], 0.1, { vol: 0.45 });
      break;
    }
  }
}

export const Sfx = { unlock, play, scream, setListener, setVolume, bus };
