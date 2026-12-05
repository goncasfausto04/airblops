/* ==========================================================================
 * Sfx — procedural Web Audio
 * --------------------------------------------------------------------------
 * Every sound is synthesised from noise bursts and oscillators, so no audio
 * files are needed. Sounds with a world position are attenuated, low-passed
 * and panned relative to the listener (set every frame from the camera).
 *
 * API
 *   Sfx.unlock()                  create/resume the AudioContext (only runs after a user gesture, unless the browser allows autoplay)
 *   Sfx.play(name, opts)          opts: { pos, volume, kind, suppressed, surface, delay, important }
 *   Sfx.setListener(pos, yaw)     listener position & heading
 *   Sfx.setVolume(v)              master volume 0..1
 *   Sfx.bus()                     { ctx, out, reverb } once unlocked, else null (used by Music)
 * ========================================================================== */
import { Config } from '../core/config.js';

let ctx = null, master = null, reverbIn = null, noiseBuffer = null;
let voices = 0;
const L = { x: 0, y: 1.6, z: 0, yaw: 0 };

const SHOT = {
  rifle:   { crack: [2700, 0.10, 0.85], body: [950, 0.17, 0.62], thump: [150, 44, 0.11, 0.95], tail: 0.34, vol: 0.52 },
  smg:     { crack: [3300, 0.075, 0.8], body: [1150, 0.12, 0.5], thump: [175, 55, 0.08, 0.72], tail: 0.24, vol: 0.46 },
  lmg:     { crack: [2300, 0.12, 0.92], body: [720, 0.21, 0.72], thump: [122, 40, 0.13, 1.05], tail: 0.42, vol: 0.56 },
  sniper:  { crack: [1900, 0.22, 1.0], body: [520, 0.42, 0.95], thump: [88, 28, 0.26, 1.25], tail: 0.75, vol: 0.7 },
  shotgun: { crack: [1600, 0.19, 1.0], body: [620, 0.32, 0.95], thump: [96, 32, 0.21, 1.25], tail: 0.6, vol: 0.68 },
  pistol:  { crack: [3100, 0.07, 0.7], body: [1250, 0.1, 0.45], thump: [185, 62, 0.07, 0.62], tail: 0.2, vol: 0.42 },
  magnum:  { crack: [2100, 0.14, 1.0], body: [720, 0.26, 0.82], thump: [108, 34, 0.17, 1.15], tail: 0.52, vol: 0.62 }
};

/** Lazily create the audio graph: master gain -> compressor -> output, plus a convolution reverb send. */
function unlock() {
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try { ctx = new Ctx(); } catch (e) { return null; }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 5;
    comp.attack.value = 0.002; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = Config.settings.volume;
    master.connect(comp); comp.connect(ctx.destination);

    // Generated stereo impulse response -> airy hangar/apron reverb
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
  }
  // resume() is refused (and its promise may reject) until the page has had a user gesture
  if (ctx.state !== 'running' && ctx.state !== 'closed') { try { ctx.resume().catch(() => {}); } catch (e) {} }
  return ctx;
}

function setVolume(v) { if (master) master.gain.value = v; }
function bus() { return ctx ? { ctx, out: master, reverb: reverbIn } : null; }
function setListener(pos, yaw) { L.x = pos.x; L.y = pos.y; L.z = pos.z; L.yaw = yaw; }

/** Output chain for one sound: gain -> distance low-pass -> stereo pan -> master (+ reverb send). Returns the input node. */
function chain(pos, vol, rev = 0.25) {
  const g = ctx.createGain();
  let node = g;
  let outVol = vol;
  if (pos) {
    const dx = pos.x - L.x, dy = pos.y - L.y, dz = pos.z - L.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    outVol = vol / (1 + Math.pow(dist / 10, 1.4));
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.max(700, 18000 / (1 + dist * 0.09));
    g.connect(lp); node = lp;
    if (ctx.createStereoPanner && dist > 0.05) {
      const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
      const pan = Math.max(-1, Math.min(1, (dx * rx + dz * rz) / dist));
      const p = ctx.createStereoPanner(); p.pan.value = pan * 0.8;
      node.connect(p); node = p;
    }
    rev = Math.min(0.9, rev + dist * 0.012);
  }
  g.gain.value = outVol;
  node.connect(master);
  if (rev > 0) { const s = ctx.createGain(); s.gain.value = rev; node.connect(s); s.connect(reverbIn); }
  return g;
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

function click(dest, t, freq, vol = 0.3, dur = 0.03) {
  noise(dest, t, dur, { type: 'bandpass', freq, q: 3.5, vol });
}

function play(type, opts = {}) {
  const c = unlock();
  if (!c) return;
  if (voices > 90 && !opts.important) return;
  const t = c.currentTime + (opts.delay || 0);
  const pos = opts.pos || null;

  switch (type) {
    case 'shot': {
      const p = SHOT[opts.kind] || SHOT.rifle;
      const sup = !!opts.suppressed;
      const vol = (opts.volume ?? 1) * p.vol * (sup ? 0.42 : 1);
      const out = chain(pos, vol, sup ? 0.08 : p.tail * (pos ? 0.6 : 0.45));
      if (sup) {
        noise(out, t, 0.07, { type: 'bandpass', freq: 650, q: 1.2, vol: 1.0 });
        noise(out, t, 0.035, { type: 'highpass', freq: 3800, vol: 0.55 });
        tone(out, t, 0.06, { type: 'sine', f0: 140, f1: 60, vol: 0.6 });
        click(out, t + 0.012, 2600, 0.5);
      } else {
        const j = 0.93 + Math.random() * 0.14;
        noise(out, t, p.crack[1], { type: 'lowpass', freq: p.crack[0] * j, freqEnd: p.crack[0] * 0.35, vol: p.crack[2] });
        noise(out, t, p.body[1], { type: 'bandpass', freq: p.body[0] * j, freqEnd: p.body[0] * 0.5, q: 0.8, vol: p.body[2] });
        tone(out, t, p.thump[2], { type: 'sine', f0: p.thump[0] * j, f1: p.thump[1], vol: p.thump[3] });
        if (!pos) click(out, t + 0.004, 4200, 0.25, 0.02);
      }
      break;
    }
    case 'footstep': {
      const out = chain(pos, opts.volume ?? 0.16, 0.05);
      const f = 380 + Math.random() * 260;
      noise(out, t, 0.075, { type: 'bandpass', freq: f * 2.2, q: 1.1, vol: 0.9 });
      tone(out, t, 0.05, { type: 'sine', f0: f * 0.25, f1: 50, vol: 0.5 });
      break;
    }
    case 'explosion': {
      const out = chain(pos, 1.0, 0.65);
      noise(out, t, 1.4, { type: 'lowpass', freq: 1400, freqEnd: 120, vol: 1.0 });
      tone(out, t, 0.7, { type: 'sine', f0: 72, f1: 22, vol: 1.3 });
      noise(out, t + 0.03, 0.35, { type: 'highpass', freq: 2200, vol: 0.35 });
      for (let i = 0; i < 5; i++) click(out, t + 0.15 + Math.random() * 0.6, 1800 + Math.random() * 2500, 0.18, 0.04);
      break;
    }
    case 'mag_out': { const out = chain(pos, 0.35, 0.05); click(out, t, 2200, 0.7); noise(out, t + 0.02, 0.09, { type: 'bandpass', freq: 1500, q: 1.5, vol: 0.35 }); break; }
    case 'mag_in': { const out = chain(pos, 0.4, 0.05); noise(out, t, 0.05, { type: 'bandpass', freq: 1200, q: 1.5, vol: 0.4 }); click(out, t + 0.05, 2800, 0.9); click(out, t + 0.075, 1800, 0.5); break; }
    case 'charge': { const out = chain(pos, 0.4, 0.05); noise(out, t, 0.12, { type: 'bandpass', freq: 1800, freqEnd: 3400, q: 2, vol: 0.5 }); click(out, t + 0.14, 2400, 0.9); break; }
    case 'bolt_up': { const out = chain(pos, 0.4, 0.05); click(out, t, 3200, 0.8); break; }
    case 'bolt_back': { const out = chain(pos, 0.4, 0.05); noise(out, t, 0.1, { type: 'bandpass', freq: 2600, freqEnd: 1600, q: 2.2, vol: 0.6 }); break; }
    case 'bolt_fwd': { const out = chain(pos, 0.4, 0.05); noise(out, t, 0.08, { type: 'bandpass', freq: 1600, freqEnd: 2800, q: 2.2, vol: 0.6 }); click(out, t + 0.09, 2400, 0.9); break; }
    case 'pump': {
      const out = chain(pos, 0.5, 0.06);
      noise(out, t, 0.08, { type: 'bandpass', freq: 1300, freqEnd: 900, q: 2, vol: 0.8 }); click(out, t + 0.08, 2000, 0.8);
      noise(out, t + 0.16, 0.08, { type: 'bandpass', freq: 900, freqEnd: 1500, q: 2, vol: 0.8 }); click(out, t + 0.24, 2600, 0.9);
      break;
    }
    case 'shell_in': { const out = chain(pos, 0.35, 0.04); noise(out, t, 0.05, { type: 'bandpass', freq: 1100, q: 2, vol: 0.6 }); click(out, t + 0.05, 2300, 0.7); break; }
    case 'slide_rel': { const out = chain(pos, 0.4, 0.05); click(out, t, 3000, 0.9); noise(out, t, 0.05, { type: 'bandpass', freq: 2400, q: 2, vol: 0.4 }); break; }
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
      const out = chain(null, 0.36, 0.08);
      tone(out, t, 0.06, { type: 'sine', f0: 1500, f1: 700, vol: 0.9 });
      tone(out, t + 0.02, 0.2, { type: 'triangle', f0: 2750, vol: 0.5 });
      tone(out, t + 0.07, 0.24, { type: 'triangle', f0: 4120, vol: 0.32 });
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
      } else if (surf === 'flesh') {
        noise(out, t, 0.06, { type: 'lowpass', freq: 600, vol: 0.9 });
      } else {
        noise(out, t, 0.07, { type: 'bandpass', freq: 1700, q: 0.9, vol: 0.9 });
      }
      if (opts.ricochet && Math.random() < 0.35) tone(out, t + 0.02, 0.28, { type: 'sine', f0: 3200, f1: 1100, vol: 0.18 });
      break;
    }
    case 'knife_slash': { const out = chain(null, 0.35, 0.04); noise(out, t, 0.2, { type: 'bandpass', freq: 600, freqEnd: 3200, q: 1.6, vol: 0.8, attack: 0.04 }); break; }
    case 'knife_hit': { const out = chain(null, 0.45, 0.04); noise(out, t, 0.08, { type: 'lowpass', freq: 900, vol: 0.9 }); tone(out, t, 0.08, { type: 'sine', f0: 160, f1: 60, vol: 0.7 }); break; }
    case 'knife_flip': {
      const out = chain(null, 0.28, 0.05);
      for (let i = 0; i < 4; i++) { click(out, t + i * 0.13, 3600 + Math.random() * 1200, 0.7, 0.02); tone(out, t + i * 0.13, 0.05, { type: 'triangle', f0: 5200 - i * 300, vol: 0.18 }); }
      break;
    }
    case 'nade_pin': { const out = chain(null, 0.3, 0.03); click(out, t, 4200, 0.8); tone(out, t + 0.02, 0.08, { type: 'triangle', f0: 5400, vol: 0.2 }); break; }
    case 'nade_bounce': { const out = chain(pos, 0.3, 0.05); tone(out, t, 0.08, { type: 'triangle', f0: 1700 + Math.random() * 500, f1: 1200, vol: 0.6 }); click(out, t, 1400, 0.5); break; }
    case 'land': { const out = chain(null, 0.22, 0.02); noise(out, t, 0.12, { type: 'lowpass', freq: 500, vol: 0.9 }); tone(out, t, 0.1, { type: 'sine', f0: 90, f1: 40, vol: 0.6 }); break; }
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
  }
}

export const Sfx = { unlock, play, setListener, setVolume, bus };
