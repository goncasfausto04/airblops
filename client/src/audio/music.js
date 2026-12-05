/* ==========================================================================
 * Music — procedural menu theme
 * --------------------------------------------------------------------------
 * An original, easy-going synth piece in A minor (Am · F · C · G, one chord
 * per bar, 92 bpm), synthesised with Web Audio: soft pad chords, a round bass,
 * an echoing arpeggio, light drums and two lead melodies. It sits in the
 * mid-range so laptop speakers carry it, with nothing harsh or droning.
 * Layers come in over the first sections, then the arrangement cycles.
 * No audio files.
 *
 * A timer schedules whole bars a little ahead of the audio clock, so a page
 * timer slowed down in a background tab doesn't leave gaps. Each play() builds
 * its own small graph into the Sfx master bus (so the volume setting applies);
 * stop() fades it out and lets it go.
 *
 * API
 *   Music.play()      start (true if started); audio must have been unlocked (Sfx.unlock)
 *   Music.stop()      fade out
 *   Music.playing()   whether a theme is playing (or fading in)
 * ========================================================================== */
import { Sfx } from './sfx.js';

const BEAT = 60 / 92, BAR = BEAT * 4;
const LOOKAHEAD = 1.6;                 // seconds of music scheduled ahead of the clock
const LEVEL = 0.62, FADE_IN = 2.0, FADE_OUT = 1.0;

/** One chord per bar: pad voicing, bass note and arpeggio notes (MIDI). */
const CHORDS = [
  { pad: [57, 60, 64, 69], bass: 45, arp: [69, 72, 76, 81] },   // Am
  { pad: [53, 57, 60, 65], bass: 41, arp: [65, 69, 72, 77] },   // F
  { pad: [52, 55, 60, 64], bass: 48, arp: [60, 64, 67, 72] },   // C
  { pad: [55, 59, 62, 67], bass: 43, arp: [62, 67, 71, 74] }    // G
];
const ARP = [0, 2, 1, 3, 2, 1, 3, 2];  // eighth-note pattern over the chord's arp notes

/** Two lead melodies over eight bars: [bar, beat, MIDI note, length in beats]. */
const LEADS = [
  [[0, 0, 69, 1], [0, 1, 72, 1], [0, 2, 76, 2], [1, 0, 77, 1.5], [1, 1.5, 76, 0.5], [1, 2, 72, 2],
    [2, 0, 67, 1], [2, 1, 72, 1], [2, 2, 76, 1.5], [2, 3.5, 74, 0.5], [3, 0, 74, 2], [3, 2, 71, 2],
    [4, 0, 69, 1], [4, 1, 72, 1], [4, 2, 76, 1], [4, 3, 81, 1], [5, 0, 79, 1], [5, 1, 77, 1], [5, 2, 76, 1], [5, 3, 72, 1],
    [6, 0, 76, 1.5], [6, 1.5, 74, 0.5], [6, 2, 72, 2], [7, 0, 71, 1], [7, 1, 74, 3]],
  [[0, 0, 76, 0.5], [0, 0.5, 76, 0.5], [0, 1, 74, 0.5], [0, 1.5, 72, 0.5], [0, 2, 69, 2],
    [1, 0, 69, 0.5], [1, 0.5, 72, 0.5], [1, 1, 77, 1], [1, 2, 76, 1], [1, 3, 72, 1],
    [2, 0, 79, 1.5], [2, 1.5, 76, 0.5], [2, 2, 72, 2], [3, 0, 74, 1], [3, 1, 71, 1], [3, 2, 67, 2],
    [4, 0, 72, 0.5], [4, 0.5, 74, 0.5], [4, 1, 76, 1], [4, 2, 81, 2], [5, 0, 81, 1], [5, 1, 79, 1], [5, 2, 77, 1], [5, 3, 76, 1],
    [6, 0, 76, 1], [6, 1, 79, 1], [6, 2, 76, 1], [6, 3, 74, 1], [7, 0, 74, 2], [7, 2, 71, 1], [7, 3, 72, 1]]
];

/**
 * Arrangement, in sections of `bars` bars: intro (pad + arpeggio), groove (bass and kick),
 * two melody sections with the full kit, a short breakdown; after the intro, sections 1-4 repeat.
 */
const SECTIONS = [
  { bars: 4, arp: true, bass: false, kick: false, kit: false, lead: -1 },
  { bars: 8, arp: true, bass: true, kick: true, kit: false, lead: -1 },
  { bars: 8, arp: true, bass: true, kick: true, kit: true, lead: 0 },
  { bars: 8, arp: true, bass: true, kick: true, kit: true, lead: 1 },
  { bars: 4, arp: true, bass: true, kick: false, kit: false, lead: -1 }
];
const CYCLE = SECTIONS.slice(1).reduce((n, s) => n + s.bars, 0);

/** Section and bar-in-section for the n-th bar of the piece. */
function sectionAt(n) {
  if (n < SECTIONS[0].bars) return [SECTIONS[0], n];
  let k = (n - SECTIONS[0].bars) % CYCLE;
  for (let i = 1; i < SECTIONS.length; i++) {
    if (k < SECTIONS[i].bars) return [SECTIONS[i], k];
    k -= SECTIONS[i].bars;
  }
  return [SECTIONS[1], 0];
}

const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
let current = null, noiseBuf = null;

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

/** Build one theme: its output graph and the bar scheduler. Returns { stop }. */
function theme({ ctx, out, reverb }) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = ctx.currentTime + 0.1;
  const level = ctx.createGain();
  level.gain.setValueAtTime(0, t0);
  level.gain.linearRampToValueAtTime(LEVEL, t0 + FADE_IN);
  level.connect(out);
  const wet = ctx.createGain(); wet.gain.value = 0.35; wet.connect(reverb);
  level.connect(wet);

  // Echo for the arpeggio and lead: dotted-eighth delay, darker on each repeat
  const echo = ctx.createDelay(2); echo.delayTime.value = BEAT * 0.75;
  const fb = ctx.createGain(); fb.gain.value = 0.32;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2400;
  const echoIn = ctx.createGain(); echoIn.gain.value = 0.35;
  echoIn.connect(echo); echo.connect(tone); tone.connect(fb); fb.connect(echo); tone.connect(level);

  const g = { ctx, dest: level, echoIn };
  let n = 0, nextBar = t0 + 0.15;
  const tick = () => {
    while (nextBar < ctx.currentTime + LOOKAHEAD) { bar(g, n, nextBar); n++; nextBar += BAR; }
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
      setTimeout(() => { level.disconnect(); echo.disconnect(); fb.disconnect(); }, (FADE_OUT + LOOKAHEAD + 3) * 1000);
    }
  };
}

/** Schedule one bar. */
function bar(g, n, t) {
  const [sec, k] = sectionAt(n), chord = CHORDS[n % 4];
  pad(g, chord.pad, t, BAR);
  if (sec.arp) ARP.forEach((i, j) => pluck(g, chord.arp[i], t + j * BEAT * 0.5, j % 4 === 0 ? 0.05 : 0.034));
  if (sec.bass) [[0, 1.5], [1.5, 0.5], [2, 1.5], [3.5, 0.5]].forEach(([b, len], j) => bass(g, chord.bass + (j === 3 ? 12 : 0), t + b * BEAT, len * BEAT, j % 2 ? 0.07 : 0.11));
  if (sec.kick) [0, 2, ...(k % 2 ? [2.5] : [])].forEach((b) => kick(g, t + b * BEAT));
  if (sec.kit) {
    [1, 3].forEach((b) => snare(g, t + b * BEAT));
    for (let b = 0.5; b < 4; b += 1) hat(g, t + b * BEAT);
  }
  if (sec.lead >= 0) LEADS[sec.lead].forEach(([lb, b, note, len]) => { if (lb === k % 8) lead(g, note, t + b * BEAT, len * BEAT); });
}

/** Pad chord: two detuned triangles per note under a soft low-pass, gentle swell. */
function pad({ ctx, dest }, notes, t, dur) {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.4;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(0.028, t + 0.35);
  env.gain.setValueAtTime(0.028, t + dur - 0.1);
  env.gain.linearRampToValueAtTime(0, t + dur + 0.5);
  lp.connect(env); env.connect(dest);
  notes.forEach((nt) => [-6, 6].forEach((cents) => {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(nt); o.detune.value = cents;
    o.connect(lp); o.start(t); o.stop(t + dur + 0.55);
  }));
}

/** Round bass: a sine with a quiet triangle an octave up so small speakers still hear it. */
function bass({ ctx, dest }, note, t, dur, vol) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(vol, t + 0.015);
  env.gain.exponentialRampToValueAtTime(vol * 0.45, t + dur * 0.8);
  env.gain.linearRampToValueAtTime(0, t + dur);
  env.connect(dest);
  [[1, 'sine', 1], [2, 'triangle', 0.3]].forEach(([mul, type, v]) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz(note) * mul;
    const og = ctx.createGain(); og.gain.value = v;
    o.connect(og); og.connect(env); o.start(t); o.stop(t + dur + 0.05);
  });
}

/** Short bell-like pluck into the echo. */
function pluck({ ctx, dest, echoIn }, note, t, vol) {
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(note);
  const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = hz(note) * 2;
  const g2 = ctx.createGain(); g2.gain.value = 0.18;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(vol, t + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0005, t + 0.5);
  o.connect(env); o2.connect(g2); g2.connect(env);
  env.connect(dest); env.connect(echoIn);
  o.start(t); o.stop(t + 0.55); o2.start(t); o2.stop(t + 0.55);
}

/** Soft kick: a sine dropping in pitch. */
function kick({ ctx, dest }, t) {
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.16);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.32, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(env); env.connect(dest); o.start(t); o.stop(t + 0.32);
}

/** Brushed snare: band-passed noise with a little tone underneath. */
function snare({ ctx, dest }, t) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 0.7;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.07, t); env.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  src.connect(bp); bp.connect(env); env.connect(dest);
  src.start(t, Math.random() * 0.5); src.stop(t + 0.18);
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 185;
  const og = ctx.createGain(); og.gain.setValueAtTime(0.05, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
  o.connect(og); og.connect(dest); o.start(t); o.stop(t + 0.1);
}

/** Quiet closed hi-hat on the off-beats. */
function hat({ ctx, dest }, t) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.018, t); env.gain.exponentialRampToValueAtTime(0.0005, t + 0.035);
  src.connect(hp); hp.connect(env); env.connect(dest);
  src.start(t, Math.random() * 0.5); src.stop(t + 0.05);
}

/** Lead note: a soft sine with a quiet octave, delayed vibrato, into the echo. */
function lead({ ctx, dest, echoIn }, note, t, dur) {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(0.07, t + 0.03);
  env.gain.exponentialRampToValueAtTime(0.045, t + Math.min(dur, 0.4));
  env.gain.setValueAtTime(0.045, t + Math.max(0.05, dur - 0.08));
  env.gain.linearRampToValueAtTime(0, t + dur + 0.2);
  lp.connect(env); env.connect(dest); env.connect(echoIn);
  const vib = ctx.createOscillator(); vib.frequency.value = 5.2;
  const vd = ctx.createGain();
  vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(7, t + Math.min(dur, 0.6));
  vib.connect(vd);
  [[1, 'sine', 1], [2, 'triangle', 0.16]].forEach(([mul, type, v]) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz(note) * mul;
    vd.connect(o.detune);
    const og = ctx.createGain(); og.gain.value = v;
    o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.25);
  });
  vib.start(t); vib.stop(t + dur + 0.25);
}

export const Music = { play, stop, playing: () => current !== null };
