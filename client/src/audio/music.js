/* ==========================================================================
 * Music — procedural menu theme
 * --------------------------------------------------------------------------
 * An original slow piece in D minor (Dm · B♭ · Gm · A, two bars each, 70 bpm),
 * synthesised with Web Audio: a filtered drone with wind, soft pad chords and
 * bass, an echoing arpeggio, a heartbeat kick, a lead line and the odd Geiger
 * counter tick. Layers come in over the first loops, then the arrangement
 * cycles. No audio files.
 *
 * A timer schedules whole bars a little ahead of the audio clock, so a page
 * timer slowed down in a background tab doesn't leave gaps. Each play() builds
 * its own small graph into the Sfx master bus (so the volume setting applies);
 * stop() fades it out and lets it go.
 *
 * API
 *   Music.play()      start (true if started); needs Sfx.unlock() from a user gesture first
 *   Music.stop()      fade out
 *   Music.playing()   whether a theme is playing (or fading in)
 * ========================================================================== */
import { Sfx } from './sfx.js';

const BEAT = 60 / 70, BAR = BEAT * 4;
const LOOKAHEAD = 1.6;                 // seconds of music scheduled ahead of the clock
const LEVEL = 0.8, FADE_IN = 2.5, FADE_OUT = 1.2;

/** One chord per two bars: pad voicing, bass note and arpeggio notes (MIDI). */
const CHORDS = [
  { pad: [50, 57, 60, 65], bass: 38, arp: [62, 65, 69, 72] },   // Dm7
  { pad: [46, 53, 57, 62], bass: 34, arp: [58, 62, 65, 69] },   // B♭maj7
  { pad: [43, 50, 58, 62], bass: 31, arp: [55, 58, 62, 67] },   // Gm
  { pad: [45, 52, 57, 61], bass: 33, arp: [57, 61, 64, 69] }    // A
];
const ARP = [0, 2, 1, 3, 2, 1, 3, 2];  // eighth-note pattern over the chord's arp notes

/** Two lead lines over the eight-bar loop: [bar, beat, MIDI note, length in beats]. */
const LEADS = [
  [[0, 0, 69, 2], [0, 2, 65, 1], [0, 3, 64, 1], [1, 0, 62, 3],
    [2, 0, 65, 1.5], [2, 1.5, 67, 0.5], [2, 2, 69, 2], [3, 0, 70, 2], [3, 2, 69, 2],
    [4, 0, 67, 2], [4, 2, 74, 2], [5, 0, 70, 1], [5, 1, 69, 1], [5, 2, 67, 2],
    [6, 0, 64, 2], [6, 2, 73, 2], [7, 0, 69, 4]],
  [[0, 0, 74, 1.5], [0, 1.5, 72, 0.5], [0, 2, 69, 2], [1, 0, 65, 1], [1, 1, 67, 1], [1, 2, 69, 2],
    [2, 0, 74, 2], [2, 2, 77, 2], [3, 0, 74, 4],
    [4, 0, 70, 1.5], [4, 1.5, 69, 0.5], [4, 2, 67, 2], [5, 0, 62, 2], [5, 2, 67, 2],
    [6, 0, 69, 1], [6, 1, 67, 1], [6, 2, 64, 1], [6, 3, 61, 1], [7, 0, 64, 4]]
];

/** Arrangement per eight-bar loop: intro, arpeggio, two lead sections, a breather; then 2-4 repeat. */
const SECTIONS = [
  { arp: false, kick: false, lead: -1 },
  { arp: true, kick: false, lead: -1 },
  { arp: true, kick: true, lead: 0 },
  { arp: true, kick: true, lead: 1 },
  { arp: true, kick: false, lead: -1 }
];
const section = (loop) => SECTIONS[loop < 2 ? loop : 2 + ((loop - 2) % 3)];

const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
let current = null;

function play() {
  if (current) return true;
  const bus = Sfx.bus();
  if (!bus) return false;
  current = theme(bus);
  return true;
}

function stop() {
  if (!current) return;
  current.stop();
  current = null;
}

/** Build one theme: its output graph, the drone and the bar scheduler. Returns { stop }. */
function theme({ ctx, out, reverb }) {
  const t0 = ctx.currentTime + 0.1;
  const level = ctx.createGain();
  level.gain.setValueAtTime(0, t0);
  level.gain.linearRampToValueAtTime(LEVEL, t0 + FADE_IN);
  level.connect(out);
  const wet = ctx.createGain(); wet.gain.value = 0.5; wet.connect(reverb);
  level.connect(wet);

  // Echo for the arpeggio and lead: dotted-eighth delay, darkened on each repeat
  const echo = ctx.createDelay(2); echo.delayTime.value = BEAT * 0.75;
  const fb = ctx.createGain(); fb.gain.value = 0.38;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 1800;
  const echoIn = ctx.createGain(); echoIn.gain.value = 0.45;
  echoIn.connect(echo); echo.connect(tone); tone.connect(fb); fb.connect(echo); tone.connect(level);

  const sources = drone(ctx, level, t0);
  let loopBar = 0, nextBar = t0 + 0.2;
  const tick = () => {
    while (nextBar < ctx.currentTime + LOOKAHEAD) {
      bar(ctx, level, echoIn, loopBar, nextBar);
      loopBar++; nextBar += BAR;
    }
  };
  tick();
  const timer = setInterval(tick, 250);

  return {
    stop() {
      clearInterval(timer);
      const now = ctx.currentTime;
      level.gain.cancelScheduledValues(now);
      level.gain.setValueAtTime(level.gain.value, now);
      level.gain.linearRampToValueAtTime(0, now + FADE_OUT);
      sources.forEach((s) => { try { s.stop(now + FADE_OUT + 0.1); } catch (e) {} });
      setTimeout(() => { level.disconnect(); echo.disconnect(); fb.disconnect(); }, (FADE_OUT + LOOKAHEAD + 4) * 1000);
    }
  };
}

/** Continuous bed: two detuned saws on low D with a slowly breathing filter, a fifth, and wind. */
function drone(ctx, dest, t) {
  const sources = [];
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 3;
  const g = ctx.createGain(); g.gain.value = 0.11;
  lp.connect(g); g.connect(dest);
  [-7, 7].forEach((cents) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(38); o.detune.value = cents;
    o.connect(lp); sources.push(o);
  });
  const fifth = ctx.createOscillator(); fifth.type = 'sine'; fifth.frequency.value = hz(45);
  const fg = ctx.createGain(); fg.gain.value = 0.035; fifth.connect(fg); fg.connect(dest); sources.push(fifth);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.045;
  const depth = ctx.createGain(); depth.gain.value = 140; lfo.connect(depth); depth.connect(lp.frequency); sources.push(lfo);

  // Wind: looped noise through a wandering band-pass
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0, b = 0; i < d.length; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b * 6; }
  const wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.7;
  const wg = ctx.createGain(); wg.gain.value = 0.05;
  const gust = ctx.createOscillator(); gust.frequency.value = 0.07;
  const gd = ctx.createGain(); gd.gain.value = 0.035; gust.connect(gd); gd.connect(wg.gain);
  const sweep = ctx.createOscillator(); sweep.frequency.value = 0.031;
  const sd = ctx.createGain(); sd.gain.value = 180; sweep.connect(sd); sd.connect(bp.frequency);
  wind.connect(bp); bp.connect(wg); wg.connect(dest);
  sources.push(wind, gust, sweep);
  sources.forEach((s) => s.start(t));
  return sources;
}

/** Schedule one bar of the loop. */
function bar(ctx, dest, echoIn, n, t) {
  const loop = Math.floor(n / 8), b = n % 8, sec = section(loop), chord = CHORDS[b >> 1];
  if (b % 2 === 0) {
    pad(ctx, dest, chord.pad, t, BAR * 2);
    bass(ctx, dest, chord.bass, t, BAR * 2);
  }
  if (sec.arp) ARP.forEach((k, i) => pluck(ctx, dest, echoIn, chord.arp[k], t + i * BEAT * 0.5, i % 4 === 0 ? 0.075 : 0.05));
  if (sec.kick) [0, 0.42, 2, 2.42].forEach((beat, i) => kick(ctx, dest, t + beat * BEAT, i % 2 ? 0.28 : 0.45));
  if (sec.lead >= 0) LEADS[sec.lead].forEach(([lb, beat, note, len]) => { if (lb === b) lead(ctx, dest, echoIn, note, t + beat * BEAT, len * BEAT); });
  for (let beat = 0; beat < 4; beat++) if (Math.random() < 0.3) geiger(ctx, dest, t + (beat + Math.random()) * BEAT);
}

/** Pad chord: two detuned saws per note through one soft low-pass, slow swell. */
function pad(ctx, dest, notes, t, dur) {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 850; lp.Q.value = 0.5;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.03, t + 1.4);
  g.gain.setValueAtTime(0.03, t + dur - 0.6);
  g.gain.linearRampToValueAtTime(0, t + dur + 1.2);
  lp.connect(g); g.connect(dest);
  notes.forEach((n) => [-9, 9].forEach((cents) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = cents;
    o.connect(lp); o.start(t); o.stop(t + dur + 1.3);
  }));
}

function bass(ctx, dest, note, t, dur) {
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(note + 12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.11, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.05, t + 1.5);
  g.gain.setValueAtTime(0.05, t + dur - 0.3);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}

/** Short bell-like pluck into the echo. */
function pluck(ctx, dest, echoIn, note, t, vol) {
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(note);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0008, t + 0.7);
  o.connect(g); g.connect(dest); g.connect(echoIn);
  o.start(t); o.stop(t + 0.75);
}

/** Muffled heartbeat thump: a sine dropping in pitch. */
function kick(ctx, dest, t, vol) {
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.22);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.4);
}

/** Lead note: triangle plus a quiet octave, with a delayed vibrato. */
function lead(ctx, dest, echoIn, note, t, dur) {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.075, t + 0.09);
  g.gain.setValueAtTime(0.075, t + Math.max(0.1, dur - 0.15));
  g.gain.linearRampToValueAtTime(0, t + dur + 0.35);
  lp.connect(g); g.connect(dest); g.connect(echoIn);
  const vib = ctx.createOscillator(); vib.frequency.value = 5;
  const vd = ctx.createGain();
  vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(9, t + Math.min(dur, 0.8));
  vib.connect(vd);
  [[1, 'triangle', 1], [2, 'sine', 0.25]].forEach(([mul, type, vol]) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz(note) * mul;
    vd.connect(o.detune);
    const og = ctx.createGain(); og.gain.value = vol;
    o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.4);
  });
  vib.start(t); vib.stop(t + dur + 0.4);
}

/** A few Geiger-counter clicks close together. */
function geiger(ctx, dest, t) {
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
  hp.connect(dest);
  for (let i = 0, n = 1 + Math.floor(Math.random() * 3), at = t; i < n; i++, at += 0.02 + Math.random() * 0.09) {
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 3200 + Math.random() * 1500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.03, at); g.gain.exponentialRampToValueAtTime(0.0005, at + 0.006);
    o.connect(g); g.connect(hp); o.start(at); o.stop(at + 0.008);
  }
}

export const Music = { play, stop, playing: () => current !== null };
