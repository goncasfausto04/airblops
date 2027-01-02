/* ==========================================================================
 * Sfx — Web Audio
 * Blends bundled recordings and procedural sounds. Shots are rendered to
 * buffers in gunshots.js. Sounds with a world position are attenuated, low-passed
 * and panned relative to the listener (set every frame from the camera).
 *
 * API
 *   Sfx.unlock()                  create/resume the AudioContext (only runs after a user gesture, unless the browser allows autoplay)
 *   Sfx.play(name, opts)          opts: { pos, volume, kind, suppressed, surface, delay, important }
 *   Sfx.passBy(from, end, eye)   a bullet's closest approach on the actual shot segment
 *   Sfx.setWorld(World)           enable map acoustics (optional for offline renders)
 *   Sfx.setListener(pos, yaw)     listener position & heading
 *   Sfx.setVolume(v)              master volume 0..1
 *   Sfx.setAmbience(v)            outdoor ambience volume under master, 0..1
 *   Sfx.scream(o)                 a runner's or sprinter's cry, held while wanted (o.shrill: the sprinter's): { set(pos, level) every frame, stop() } (or null)
 *   Sfx.carMotor()                the bomb car's motor, held while it drives: { set(pos, speed) every frame (m/s), stop() }
 *   Sfx.carPop(pos)               the bomb car shot down: a small pop and a fizzle, nothing like a blast
 *   Sfx.bus()                     { ctx, out, reverb, outside } once unlocked, else null
 *
 * Zombies mode adds: z_groan, z_gurgle (a bloater's), z_snarl, z_swipe, z_die, z_burst (a bloater
 * bursting), z_climb, z_rise (positional),
 * round_start, round_end, game_over, buy, deny, perk, overhaul, crate_open,
 * crate_tick, crate_ready, crate_leave, door, pu_spawn, pu_maxammo, pu_instakill,
 * pu_kaboom, pu_double, down, revive. These cues use synthesis.
 * ========================================================================== */
import { Config } from '../core/config.js';
import { GUN_KINDS, renderShot } from './gunshots.js';
import { FOLEY_RATE, renderFoley } from './foley.js';
import { clip } from './recordings.js';
import { createSpace } from './space.js';

let ctx = null, master = null, reverbIn = null, noiseBuffer = null;
let space, world, details, detailSend, ambience;
let voices = 0, lastKill = -Infinity, lastPane = -Infinity, lastBlast = -Infinity, lastRicochet = -Infinity;
const L = { x: 0, y: 1.6, z: 0, yaw: 0 };

// Levels for a loud report, its reverb send and the original suppressed mix.
// Keep suppressor gains independent when balancing the recorded cores.
const SHOT = {
  rifle:   { vol: 0.84, rev: 0.12,  quiet: 0.53 },
  bullpup: { vol: 0.84, rev: 0.12,  quiet: 0.53 },
  scar:    { vol: 0.90, rev: 0.14,  quiet: 0.56 },
  battle:  { vol: 0.93, rev: 0.15,  quiet: 0.58 },
  smg:     { vol: 0.56, rev: 0.08,  quiet: 0.46 },
  ump:     { vol: 0.55, rev: 0.09,  quiet: 0.47 },
  bizon:   { vol: 0.56, rev: 0.09,  quiet: 0.47 },
  lmg:     { vol: 0.92, rev: 0.12,  quiet: 0.56 },
  negev:   { vol: 0.89, rev: 0.12,  quiet: 0.54 },
  sniper:  { vol: 0.98, rev: 0.26,  quiet: 0.75 },
  boltrifle: { vol: 0.95, rev: 0.20, quiet: 0.68 },
  shotgun: { vol: 0.89, rev: 0.20,  quiet: 0.70 },
  autoshotgun: { vol: 0.84, rev: 0.17, quiet: 0.66 },
  glock:   { vol: 0.46, rev: 0.075, quiet: 0.44 },
  fiveseven: { vol: 0.52, rev: 0.085, quiet: 0.44 },
  pistol:  { vol: 0.44, rev: 0.08,  quiet: 0.44 },
  magnum:  { vol: 1.00, rev: 0.17,  quiet: 0.65 },
  ion:     { vol: 0.59, rev: 0.25 }
};
const SUPPRESSED = 0.16;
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

    space = createSpace(ctx, master, reverbIn);
    space.listen(L, L.yaw, world);
    ambience = ctx.createGain(); ambience.connect(space.outside);
    ambience.gain.setValueAtTime(Config.settings.ambience, ctx.currentTime);
    details = ctx.createGain(); detailSend = ctx.createGain();
    details.connect(space.direct); detailSend.connect(reverbIn);
    for (const g of [details, detailSend]) g.gain.setValueAtTime(1, ctx.currentTime);

    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuffer.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    warmSounds();
  }
  // resume() is refused (and its promise may reject) until the page has had a user gesture
  if (ctx.state !== 'running' && ctx.state !== 'closed') { try { ctx.resume().catch(() => {}); } catch (e) {} }
  return ctx;
}

function setVolume(v) { if (master) master.gain.value = v; }
function setAmbience(v) { if (ambience) ambience.gain.setTargetAtTime(v, ctx.currentTime, 0.015); }
function bus() { return ctx ? { ctx, out: master, reverb: reverbIn, outside: ambience } : null; }
function setWorld(scene) { world = scene; }
function setListener(pos, yaw) {
  L.x = pos.x; L.y = pos.y; L.z = pos.z; L.yaw = yaw;
  space?.listen(L, yaw, world);
}

// Counts are live sources. A whole pane now uses one. Leave capacity
// for immediate warnings before the usual 90-source limit. A local shot or
// explosion explicitly marked important still plays as before.
const DETAIL = new Set(['impact', 'glass', 'shell_drop', 'crate_tick']);
const WARNING = new Set(['knife_slash', 'knife_hit', 'nade_throw', 'footstep', 'land', 'shot', 'z_snarl', 'z_swipe', 'z_climb', 'z_rise', 'z_burst', 'nade_bounce', 'sticky_set', 'sticky_beep', 'whiz', 'car_pop']);
const FEEDBACK = new Set(['hurt', 'down', 'revive', 'hit', 'headshot', 'kill']);
const PROBE = new Set(['knife_slash', 'knife_hit', 'nade_throw', 'ion_burst', 'footstep', 'land', 'z_snarl', 'z_swipe', 'z_climb', 'z_rise', 'z_burst', 'z_groan', 'z_gurgle', 'nade_bounce', 'sticky_set', 'explosion', 'flash_bang', 'stun_bang', 'car_pop']);

// A short dip in incidental sounds, including ones already playing. Keep their
// reverb sends in step and never cancel the initial gain event in Firefox.
function makeRoom(t) {
  for (const node of [details, detailSend]) {
    node.gain.cancelScheduledValues(t + 0.001);
    node.gain.setTargetAtTime(0.35, t, 0.008);
    node.gain.setTargetAtTime(1, t + 0.18, 0.095);
  }
}

/** A one-shot source. Personal feedback and interface sounds bypass the room. */
function output(pos, vol, rev, type, opts, detail) {
  const g = ctx.createGain();
  let node = g;
  const shot = type === 'shot';
  const physical = pos || shot || type === 'footstep' || type === 'land' || type === 'slide' || type === 'jump';
  if (pos) {
    // Gun sites already probed both paths. Only probe other significant sounds.
    const lift = type === 'footstep' || type === 'land' ? 0.14 : type === 'z_swipe' || type === 'z_snarl' ? 1.2 : 0;
    const source = shot ? opts : PROBE.has(type) ? space.probe(pos, lift) : null;
    const p = space.place(pos, vol, rev, source);
    vol = p.vol; rev = p.rev;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = p.cut;
    g.connect(lp); node = lp;
    // Keep the equal-power centre gain when a source is exactly ahead or behind.
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner(); pan.pan.value = p.pan;
      node.connect(pan); node = pan;
    }
  } else if (shot && opts.indoor) {
    rev = Math.min(0.9, rev + 0.14);
    vol *= 0.94;
  }
  g.gain.value = vol;
  node.connect(detail ? details : physical ? space.direct : master);
  if (rev > 0) { const s = ctx.createGain(); s.gain.value = rev; node.connect(s); s.connect(detail ? detailSend : reverbIn); }
  return g;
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
  tail.connect(space.direct); tail.connect(send); send.connect(reverbIn);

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

  let acoustic, probeAt = -Infinity;
  let nextBend = t0 + 0.6, nextGasp = t0 + 1.6 + Math.random() * 2.5, done = false;
  const after = (at) => Math.max(at, t0 + 1e-3);   // never cancel the first events (see above)
  const ramp = (param, v, at, tc) => { param.cancelScheduledValues(after(at)); param.setTargetAtTime(v, at, tc); };
  return {
    set(pos, level = 1, now = c.currentTime) {   // (a time ahead lets tools/audio/render.mjs play frames offline)
      if (done) return;
      if (now >= probeAt) { acoustic = space.probe(pos); probeAt = now + 0.10; }
      const p = space.place(pos, 0.16 * level, 0.4, acoustic);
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

/**
 * The bomb car's electric motor, held for as long as the car is out: a low gear whine whose pitch and
 * level follow the speed, and the rattle of the gears and tyres over it (broad noise, which is what lets
 * people hear where it comes from). Nothing above 3.4 kHz, and the pitch never holds still, so that it
 * doesn't tire. Returns a handle:
 *   set(pos, speed)   call every frame (m/s); if the calls stop (a pause), it fades out by itself
 *   stop()            fade out and free it
 */
function carMotor() {
  const c = unlock();
  if (!c) return { set() {}, stop() {} };
  const t0 = c.currentTime;
  const first = (param, v) => { param.setValueAtTime(v, t0); return param; };   // (see scream() for why)
  const gain = (v, ...to) => { const g = c.createGain(); first(g.gain, v); to.forEach((d) => g.connect(d)); return g; };
  const filter = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; first(b.frequency, f); b.Q.value = q; b.connect(to); return b; };
  const pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
  if (pan.pan) first(pan.pan, 0);
  const send = gain(0.1, reverbIn);
  pan.connect(space.direct); pan.connect(send);
  const lp = filter('lowpass', 3400, 0.5, pan), amp = gain(0, lp);

  // the whine: a rounded sawtooth, a second gear a fifth and a bit above, both off one pitch
  const body = filter('lowpass', 900, 0.6, amp), whine = gain(0.42, body), mesh = gain(0.16, body);
  const oscs = [['sawtooth', 1, whine], ['triangle', 2.53, mesh]].map(([type, mul, to]) => {
    const o = c.createOscillator(); o.type = type; first(o.frequency, 95 * mul); o.connect(to);
    return { o, mul };
  });
  // the load on it wanders: slow noise on the pitch and the level
  const loop = (rate) => { const s = c.createBufferSource(); s.buffer = noiseBuffer; s.loop = true; s.playbackRate.value = rate; return s; };
  const drift = loop(0.5), slow = filter('lowpass', 2.5, 0.5, gain(5000, ...oscs.map((v) => v.o.detune)));
  drift.connect(slow); slow.connect(gain(6, whine.gain));
  // gears and tyres: broad noise, chopped by the turning wheels
  const rattle = loop(1), chop = gain(0.7, amp), rough = gain(0, chop);
  const band = filter('bandpass', 1300, 0.55, rough); rattle.connect(band);
  const tread = c.createOscillator(); tread.type = 'triangle'; first(tread.frequency, 8);
  tread.connect(gain(0.3, chop.gain));

  const srcs = [...oscs.map((v) => v.o), drift, rattle, tread];
  srcs.forEach((s) => s.start(t0, s.buffer ? Math.random() * 1.5 : undefined));
  voices++;

  let acoustic, probeAt = -Infinity, done = false;
  const after = (at) => Math.max(at, t0 + 1e-3);
  const ramp = (param, v, at, tc) => { param.cancelScheduledValues(after(at)); param.setTargetAtTime(v, at, tc); };
  return {
    set(pos, speed = 0, now = c.currentTime) {   // (a time ahead lets a render play frames offline)
      if (done) return;
      const v = Math.min(1.2, Math.abs(speed) / 8);
      if (now >= probeAt) { acoustic = space.probe(pos, 0.14); probeAt = now + 0.10; }
      const p = space.place(pos, 0.036 + 0.056 * Math.sqrt(v), 0.1, acoustic);
      amp.gain.cancelScheduledValues(after(now));
      amp.gain.setTargetAtTime(p.vol, now, 0.06);
      amp.gain.setTargetAtTime(0, now + 0.3, 0.1);
      ramp(lp.frequency, Math.min(3400, p.cut), now, 0.05);
      if (pan.pan) ramp(pan.pan, p.pan, now, 0.04);
      ramp(send.gain, p.rev, now, 0.1);
      const hz = 95 + 215 * v;
      for (const { o, mul } of oscs) ramp(o.frequency, hz * mul, now, 0.09);
      ramp(body.frequency, 520 + 900 * v, now, 0.09);
      ramp(rough.gain, 0.06 + 0.75 * v, now, 0.07);
      ramp(tread.frequency, 5 + 17 * v, now, 0.1);
    },
    stop(now = c.currentTime) {
      if (done) return;
      done = true;
      amp.gain.cancelScheduledValues(after(now));
      amp.gain.setTargetAtTime(0, now, 0.05);
      srcs.forEach((s) => s.stop(now + 0.4));
      srcs[0].onended = () => { voices--; amp.disconnect(); lp.disconnect(); pan.disconnect(); send.disconnect(); };
    }
  };
}

const carPop = (pos) => play('car_pop', { pos });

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
  const take = takes.get(key)?.length || 0;
  if (take >= (far ? FAR_TAKES : SHOT_TAKES)) return takes.get(key);
  const data = renderShot(kind, { suppressed: sup, far, rate: ctx.sampleRate, clip, take });
  const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
  buf.getChannelData(0).set(data);
  if (!takes.has(key)) takes.set(key, []);
  takes.get(key).push(buf);
  return takes.get(key);
}

/** Spread the longest renders over menu frames. Earlier playback fills its own bank on demand. */
function warmSounds() {
  const jobs = [];
  for (let i = 0; i < SHOT_TAKES; i++) for (const [kind, sup] of GUN_KINDS) {
    jobs.push(() => addTake(kind, sup, false));
    if (i < FAR_TAKES) jobs.push(() => addTake(kind, sup, true));
  }
  for (let i = 0; i < 4; i++) {
    jobs.push(() => addFoley('explosion', 'concrete'), () => addFoley('glass', 'glass'), () => addFoley('flash_bang', 'concrete'), () => addFoley('stun_bang', 'concrete'));
  }
  const next = () => { const job = jobs.shift(); if (job) { job(); setTimeout(next, 15); } };
  setTimeout(next, 200);
}

/** Play one take of a gun's report, never the same twice running, at a slightly different speed. */
function report(dest, t, kind, sup, far, vol) {
  const list = takes.get(kind + (sup ? '/s' : '') + (far ? '/far' : '')) || addTake(kind, sup, far);
  // Keep the last two out of a full bank so a long burst cannot alternate A-B-A-B.
  const available = list.filter((buf) => (list.length < 2 || buf !== list.last) && (list.length < 4 || buf !== list.previous));
  const buf = available[Math.floor(Math.random() * available.length)];
  list.previous = list.last; list.last = buf;
  const src = ctx.createBufferSource(); src.buffer = buf;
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

// Grow each bank one contact at a time. Avoid playing a repeated take on
// consecutive steps. Reuse the same buffers for local and positional playback.
const foleyBanks = new Map();
const floors = { concrete: 1, wood: 0.95, metal: 0.9, glass: 0.8, fabric: 0.65 };
const impactLevels = { concrete: 0.72, wood: 0.31, metal: 1, glass: 0.93, fabric: 0.28 };
function addFoley(type, surface) {
  const key = type + '/' + surface;
  if (!foleyBanks.has(key)) foleyBanks.set(key, []);
  const bank = foleyBanks.get(key);
  if (bank.length < 4) {
    const data = renderFoley(type, surface, bank.length, clip);
    const buf = ctx.createBuffer(1, data.length, FOLEY_RATE);
    buf.getChannelData(0).set(data);
    bank.push(buf);
  }
  return bank;
}

function foley(out, t, type, surface = 'concrete', speed = 1) {
  const bank = addFoley(type, surface);
  const index = bank.last === undefined ? 0 : (bank.last + 1 + Math.floor(Math.random() * (bank.length - 1))) % bank.length;
  bank.last = index;
  const src = ctx.createBufferSource();
  src.buffer = bank[index]; src.playbackRate.value = speed * (0.95 + Math.random() * 0.1);
  src.connect(out); src.start(t);
  voices++; src.onended = () => { voices--; };
}

// The shot ends at the first obstacle. Project onto that finite segment so
// a bullet stopped in front of the camera never whistles behind the wall.
function passBy(from, end, eye) {
  const x = end.x - from.x, y = end.y - from.y, z = end.z - from.z;
  const length2 = x * x + y * y + z * z;
  const along = (eye.x - from.x) * x + (eye.y - from.y) * y + (eye.z - from.z) * z;
  if (along <= 0 || along >= length2) return;
  const u = along / length2;
  const pos = { x: from.x + x * u, y: from.y + y * u, z: from.z + z * u };
  const miss = Math.hypot(pos.x - eye.x, pos.y - eye.y, pos.z - eye.z);
  if (miss >= 2.2 || Math.hypot(end.x - eye.x, end.y - eye.y, end.z - eye.z) < 1.4) return;
  play('whiz', { pos, volume: 0.49 - 0.1 * miss });
}

// A heavy catch moves more slowly. Keep the two recordings at their native
// rate and vary playback, leaving the action and its timing to the animation.
const SPEED = { glock: 1.28, fiveseven: 1.21, pistol: 1.15, magnum: 0.88, rifle: 1, bullpup: 0.91, battle: 0.84, scar: 0.86, smg: 1.09, ump: 0.97, bizon: 0.97, lmg: 0.70, negev: 0.78, sniper: 0.81, autoshotgun: 0.86, boltrifle: 0.93, ion: 1.17 };
const parts = new Map();
function part(out, t, name, rate, level) {
  if (!parts.has(name)) {
    const { data, rate } = clip(name);
    const buf = ctx.createBuffer(1, data.length, rate);
    buf.getChannelData(0).set(data);
    parts.set(name, buf);
  }
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = parts.get(name); src.playbackRate.value = rate * (0.95 + Math.random() * 0.1);
  // Both edits are peak-normalised. Tuck them under the lower mechanical layer.
  gain.gain.value = level * 0.4;
  src.connect(gain); gain.connect(out); src.start(t);
  voices++; src.onended = () => { voices--; };
}

function magazine(out, t, kind, insert) {
  const speed = SPEED[kind] || 1;
  if (kind === 'ion') {
    // Bleed off the old cell, spin up as the replacement docks.
    part(out, t, 'latch', speed, 0.47);
    noise(out, t + 0.01, 0.31, { type: 'bandpass', freq: insert ? 580 : 3200, freqEnd: insert ? 3400 : 810, vol: 0.55 });
    if (insert) tone(out, t, 0.42, { f0: 360, f1: 860, attack: 0.075, vol: 0.21 });
    return;
  }
  part(out, t, insert ? 'latch' : 'dry', speed, insert ? 0.89 : 0.68);
  const polymer = kind === 'bullpup' || kind === 'ump' || kind === 'glock' || kind === 'fiveseven';
  const hz = speed * (polymer ? 790 : 1220);
  noise(out, t, (insert ? 0.07 : 0.15) / speed, { type: 'bandpass', freq: hz, freqEnd: hz * (insert ? 1.6 : 0.53), vol: 0.48 });
  if (insert) clack(out, t + 0.019 / speed, hz, polymer ? 0.58 : 0.81);
  if (kind === 'lmg' || kind === 'negev') {
    for (let i = 0; i < 4; i++) part(out, t + 0.045 + i * 0.031, 'dry', 0.8 + Math.random() * 0.45, 0.41 - i * 0.07);
  }
}

function casing(out, t, kind, surface) {
  const hull = kind === 'shell', metal = surface === 'metal', wood = surface === 'wood', glass = surface === 'glass';
  const f = (hull ? 1280 : kind === 'pistol' ? 4880 : kind === 'sniper' ? 3040 : 3900) * (0.88 + Math.random() * 0.24);
  if (surface === 'fabric') {
    noise(out, t, 0.073, { freq: 920, vol: 0.56 });
    return;
  }
  const ring = hull ? 0.11 : wood ? 0.16 : 0.27;
  noise(out, t, 0.038, { type: 'bandpass', freq: metal ? 3550 : wood ? 780 : 1800, vol: 0.69 });
  tone(out, t, metal ? 0.115 : 0.065, { f0: f, vol: ring, attack: 0.0006 });
  if (metal) tone(out, t, 0.13, { f0: f * 0.43, vol: 0.22 });
  if (glass) tone(out, t, 0.086, { f0: 3150, vol: 0.17 });
  const bounce = t + (hull ? 0.04 : 0.065) + Math.random() * 0.048;
  noise(out, bounce, 0.024, { type: 'bandpass', freq: f * 0.66, vol: 0.48 });
  tone(out, bounce, 0.048, { f0: f * 1.04, vol: ring * 0.62, attack: 0.0006 });
}

/**
 * The menus' click: a 50 ms triangle tone at 1400 Hz, with its envelope in the buffer. The page is often busy right after the
 * press (the screen it opens), and the browser hears of the sound only then: a tone's envelope would be over, a buffer
 * plays whole however late it starts.
 */
let uiClick = null;
function renderClick() {
  const rate = ctx.sampleRate, b = ctx.createBuffer(1, Math.ceil(0.05 * rate), rate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) {
    const s = i / rate, env = s < 0.002 ? s / 0.002 : 0.001 ** ((s - 0.002) / 0.048);
    d[i] = 0.6 * env * (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * 1400 * s));
  }
  return b;
}

function play(type, opts = {}) {
  const c = unlock();
  if (!c) return;
  const t = c.currentTime + (opts.delay || 0);
  const pos = opts.pos || null;
  const dist = pos ? Math.hypot(pos.x - L.x, pos.y - L.y, pos.z - L.z) : 0;
  const detail = DETAIL.has(type) || (type === 'z_die' && dist > 6);
  const warning = FEEDBACK.has(type) || (pos && dist <= 16 && WARNING.has(type));
  if (!opts.important && voices >= (detail ? 52 : warning ? 90 : 74)) return;
  if (warning && (type === 'hurt' || type === 'z_swipe' || type === 'z_snarl' || type === 'nade_bounce' || voices >= 40)) makeRoom(t);
  const chain = (point, vol, rev) => output(point, vol, rev, type, opts, detail);

  switch (type) {
    case 'shot': {
      const kind = SHOT[opts.kind] ? opts.kind : 'rifle', p = SHOT[kind];
      const sup = !!opts.suppressed && !!p.quiet;
      const out = chain(pos, (opts.volume ?? 1) * (sup ? p.quiet * SUPPRESSED : p.vol), sup ? 0.05 : p.rev);
      // with distance the near take gives way to the far one: from 12 m, all of it by 60 m
      const k = Math.max(0, Math.min(1, (dist - 12) / 48));
      if (k < 1) report(out, t, kind, sup, false, 1 - k);
      if (k > 0) report(out, t, kind, sup, true, k);
      break;
    }
    case 'ion_burst': {
      if (dist > 35) break;
      const out = chain(pos, 0.36, 0.28);
      noise(out, t, 0.17, { type: 'bandpass', freq: 2100, q: 0.7, vol: 0.85 });
      noise(out, t + 0.018, 0.29, { freq: 830, vol: 0.76 });
      click(out, t + 0.046, 4300, 0.52, 0.055);
      break;
    }
    case 'footstep': case 'land': case 'jump': case 'slide': {
      const kind = opts.crawl ? 'crawl' : type;
      const base = type === 'land' ? 0.24 : type === 'jump' ? 0.075 : 0.16;
      const level = type === 'footstep' ? (pos ? 0.84 : 0.69) : 0.94;
      const vol = (opts.volume ?? base) * level * (floors[opts.surface] ?? 1);
      const speed = type === 'land' ? 0.88 : opts.sprint ? 1.1 : 1;
      foley(chain(pos, vol, 0.05), t, kind, opts.surface, speed);
      break;
    }
    case 'explosion': {
      const overlap = t - lastBlast < 0.2;
      lastBlast = t;
      foley(chain(pos, overlap ? 0.59 : 0.82, 0.51), t, type);
      break;
    }
    case 'flash_bang': foley(chain(pos, 0.72, 0.42), t, type); break;
    case 'stun_bang': foley(chain(pos, 0.72, 0.36), t, type); break;
    case 'dazed': {   // stunned: a low hum, two notes beating slowly against each other, gone with the daze (opts.duration, seconds)
      const out = chain(null, 0.11, 0), time = opts.duration || 2;
      tone(out, t, time, { f0: 196, vol: 0.6, attack: 0.25 });
      tone(out, t, time * 0.9, { f0: 198.2, vol: 0.5, attack: 0.3 });
      break;
    }
    case 'ears': {   // blinded by a flash grenade: a soft low ringing that dies away with it (opts.duration, seconds)
      const out = chain(null, 0.09, 0), time = opts.duration || 2;
      tone(out, t, time, { f0: 940, vol: 0.6, attack: 0.18 });
      tone(out, t, time * 0.8, { f0: 943.5, vol: 0.4, attack: 0.25 });
      break;
    }
    case 'car_pop': {   // the bomb car shot down: a cork's pop, a crack of plastic, and the battery fizzling out
      const out = chain(pos, 0.6, 0.08);
      tone(out, t, 0.09, { type: 'sine', f0: 420, f1: 190, vol: 0.95 });
      noise(out, t, 0.045, { type: 'bandpass', freq: 1500, q: 0.8, vol: 0.5 });
      noise(out, t + 0.05, 0.75, { type: 'bandpass', freq: 2000, freqEnd: 900, q: 1.1, vol: 0.2, attack: 0.05 });
      for (let i = 0; i < 6; i++) click(out, t + 0.1 + i * 0.09 + Math.random() * 0.05, 1500 + Math.random() * 900, 0.24 - i * 0.03, 0.03);
      break;
    }
    case 'mag_out': case 'mag_in': {
      const insert = type === 'mag_in';
      magazine(chain(pos, opts.kind === 'ion' ? 0.16 : insert ? 0.26 : 0.23, 0.05), t, opts.kind, insert);
      break;
    }
    case 'cover_up': case 'cover_down': {
      const out = chain(pos, 0.25, 0.05);
      part(out, t, 'latch', 0.68, 0.86);
      if (type === 'cover_up') noise(out, t, 0.25, { type: 'bandpass', freq: 830, freqEnd: 1600, vol: 0.63 });
      else clack(out, t + 0.009, 820, 1.25);
      break;
    }
    case 'charge': case 'slide_rel': {
      const release = type === 'slide_rel' || opts.kind === 'rifle';
      const out = chain(pos, release ? 0.26 : 0.22, 0.05), speed = SPEED[opts.kind] || 1;
      const travel = (release ? 0.028 : 0.19) / speed;
      part(out, t, 'dry', speed, 0.68);
      noise(out, t, travel, { type: 'bandpass', freq: 990 * speed, freqEnd: 2200 * speed, q: 1.3, vol: 0.67 });
      if (!release) clack(out, t + travel * 0.59, 1450 * speed, 0.58);
      part(out, t + travel, 'latch', speed * 1.18, 0.74);
      clack(out, t + travel, 1480 * speed, 0.88);
      break;
    }
    case 'bolt_up': {
      const out = chain(pos, 0.19, 0.05);
      part(out, t, 'dry', 0.77, 0.87); clack(out, t, 1900, 0.6);
      break;
    }
    case 'bolt_back': case 'bolt_fwd': {
      const out = chain(pos, 0.19, 0.05), back = type === 'bolt_back';
      noise(out, t, 0.12, { type: 'bandpass', freq: back ? 1700 : 1000, freqEnd: back ? 1000 : 1700, q: 1.4, vol: 0.69 });
      part(out, t + 0.09, 'latch', back ? 0.74 : 0.9, 0.82);
      clack(out, t + 0.09, back ? 1200 : 1400, back ? 0.65 : 0.94);
      break;
    }
    case 'pump': {
      const out = chain(pos, 0.31, 0.06);
      noise(out, t, 0.1, { type: 'bandpass', freq: 950, freqEnd: 600, q: 1.3, vol: 0.8 });
      part(out, t + 0.064, 'latch', 0.71, 0.75); clack(out, t + 0.08, 1000, 0.85);
      noise(out, t + 0.16, 0.08, { type: 'bandpass', freq: 650, freqEnd: 1050, q: 1.3, vol: 0.8 });
      part(out, t + 0.23, 'dry', 0.74, 0.82); clack(out, t + 0.24, 1250, 0.99);
      break;
    }
    case 'clip_in': {      // the clip seats in its guides, then five rounds are thumbed down past the lips
      const out = chain(pos, 0.24, 0.04);
      part(out, t, 'latch', 1.22, 0.5); clack(out, t, 1750, 0.5);
      noise(out, t + 0.17, 0.2, { type: 'bandpass', freq: 1500, freqEnd: 700, q: 1.2, vol: 0.5 });
      for (let i = 0; i < 5; i++) part(out, t + 0.18 + i * 0.037, 'dry', 1.25 - i * 0.06, 0.3 + i * 0.05);
      clack(out, t + 0.375, 980, 0.6);
      break;
    }
    case 'shell_in': {
      const out = chain(pos, 0.23, 0.04);
      noise(out, t, 0.07, { type: 'bandpass', freq: 750, q: 1.3, vol: 0.6 });
      part(out, t + 0.036, 'dry', 1.17, 0.62); clack(out, t + 0.05, 1300, 0.53);
      break;
    }
    case 'dry': {
      const out = chain(null, 0.24, 0);
      part(out, t, 'dry', SPEED[opts.kind] || 1, opts.kind === 'ion' ? 0.27 : 0.67);
      if (opts.kind === 'ion') noise(out, t, 0.12, { type: 'bandpass', freq: 3500, q: 1.3, vol: 0.2 });
      break;
    }
    case 'switch': { const out = chain(null, 0.28, 0.02); noise(out, t, 0.12, { type: 'bandpass', freq: 900, q: 0.9, vol: 0.4 }); click(out, t + 0.1, 2600, 0.6); break; }
    case 'shell_drop': casing(chain(pos, 0.12, 0.05), t, opts.kind, opts.surface); break;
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
      const out = chain(pos, opts.volume ?? 0.39, 0.04);
      noise(out, t, 0.057, { type: 'highpass', freq: 3300, vol: 0.46, attack: 0.003 });
      noise(out, t + 0.006, 0.14, { type: 'bandpass', freq: 2350, freqEnd: 510, q: 1.2, vol: 0.84, attack: 0.012 });
      break;
    }
    case 'impact': {
      const out = chain(pos, (opts.volume ?? 0.22) * (impactLevels[opts.surface] ?? 0.72), 0.055);
      foley(out, t, type, opts.surface);
      if (opts.ricochet && opts.surface === 'metal' && t - lastRicochet > 0.22 && Math.random() < 0.27) {
        lastRicochet = t;
        noise(out, t + 0.018, 0.17, { type: 'bandpass', freq: 3700, freqEnd: 1300, q: 5, vol: 0.49 });
      }
      break;
    }
    case 'knife_slash': {
      const out = chain(pos, 0.34, 0.04);
      const n = opts.heavy ? 1.65 : 1;
      noise(out, t, 0.16 * n, { type: 'bandpass', freq: 570, freqEnd: 1720, q: 0.7, vol: 0.65, attack: 0.028 * n });
      noise(out, t + 0.046 * n, 0.126, { type: 'bandpass', freq: 1850, freqEnd: 4400, q: 1.2, vol: 0.48, attack: 0.024 });
      break;
    }
    case 'knife_hit': {
      const out = chain(pos, 0.38, 0.05);
      foley(out, t, 'impact', opts.surface || 'flesh', 0.82);
      tone(out, t, 0.094, { f0: 115, vol: 0.48 });
      break;
    }
    case 'knife_inspect': {
      const out = chain(null, 0.21, 0.05);
      noise(out, t + 0.11, 0.24, { type: 'bandpass', freq: 1600, freqEnd: 3900, q: 1.45, vol: 0.27, attack: 0.068 });
      part(out, t + 0.17, 'dry', 1.38, 0.29);
      tone(out, t + 0.18, 0.24, { f0: 2350, vol: 0.043 });
      break;
    }
    case 'nade_pin': {
      const out = chain(null, 0.23, 0.035);
      part(out, t, 'dry', 1.26, 0.79);
      noise(out, t + 0.015, 0.12, { type: 'bandpass', freq: 2050, freqEnd: 3650, vol: 0.45, attack: 0.02 });
      tone(out, t + 0.054, 0.108, { f0: 2910, vol: 0.105 });
      break;
    }
    case 'nade_throw': {
      const out = chain(pos, 0.24, 0.07);
      noise(out, t, 0.22, { freq: 1050, freqEnd: 380, vol: 0.95, attack: 0.018 });
      part(out, t + 0.022, 'latch', 1.19, 0.73);
      break;
    }
    case 'sticky_set': {   // the glue slaps on, then the clips bite (into something hard)
      const out = chain(pos, 0.34, 0.06);
      noise(out, t, 0.1, { freq: 760, freqEnd: 210, vol: 1, attack: 0.002 });
      tone(out, t, 0.1, { f0: opts.body ? 120 : 165, vol: 0.6 });
      part(out, t + 0.035, opts.body ? 'dry' : 'latch', 1.1, opts.body ? 0.4 : 0.8);
      break;
    }
    case 'sticky_beep': {
      const out = chain(pos, 0.2, 0.05);
      tone(out, t, 0.055, { type: 'triangle', f0: 1180, vol: 0.55, attack: 0.003 });
      tone(out, t, 0.055, { f0: 1770, vol: 0.18, attack: 0.003 });
      break;
    }
    case 'nade_bounce': {
      const out = chain(pos, (opts.volume ?? 0.3) * (floors[opts.surface] ?? 1), 0.07);
      foley(out, t, type, opts.surface);
      break;
    }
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
      // A blast can break an entire wall at once. Keep the first shower
      // and only the individual cracks of the other panes.
      const shower = t - lastPane > 0.11;
      if (shower) lastPane = t;
      const out = chain(pos, (opts.volume ?? 0.68) * (shower ? 1 : 0.29), 0.19);
      foley(out, t, shower ? 'glass' : 'impact', 'glass');
      break;
    }
    case 'shuriken': {
      const out = chain(pos, opts.volume ?? 0.35, 0.05);
      for (let i = 0; i < 3; i++) noise(out, t + i * 0.027, 0.115, {
        type: 'bandpass', freq: 3200 - 480 * i, freqEnd: 940, q: 1.3, vol: 0.66 - i * 0.12, attack: 0.009
      });
      break;
    }
    case 'shuriken_hit': {
      const out = chain(pos, opts.volume ?? 0.32, 0.075);
      foley(out, t, 'impact', opts.surface);
      tone(out, t, 0.105, { f0: 1780 + 300 * Math.random(), vol: 0.17 });
      break;
    }
    case 'ui': {
      const src = c.createBufferSource(); src.buffer = uiClick ||= renderClick();
      src.connect(chain(null, 0.18, 0));
      src.start(t);
      voices++; src.onended = () => { voices--; };
      break;
    }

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

export const Sfx = { unlock, play, passBy, scream, carMotor, carPop, setListener, setWorld, mapId: () => world?.mapId(), setVolume, setAmbience, bus };
