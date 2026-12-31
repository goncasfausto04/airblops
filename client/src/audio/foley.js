/**
 * Foley — renderFoley(type, surface, take, clip) returns one mono take at
 * FOLEY_RATE for the cache in sfx.js. Each contact costs one playing source,
 * including its scuff, loose chips or falling shards. Times are in seconds.
 */
export const FOLEY_RATE = 24000;
const rate = FOLEY_RATE;
const between = (lo, hi) => lo + Math.random() * (hi - lo);
const samples = (seconds) => Math.round(seconds * rate);

// Filter the recorded tread, then add the resonance of the thing under it.
// The same panel responds to boots, a bullet and the body of a grenade.
const MATERIAL = {
  concrete: { top: 9400, grit: 3100, modes: [] },
  wood:     { top: 2200, grit: 1660, modes: [[196, 0.032], [437, 0.021]] },
  metal:    { top: 5300, grit: 4700, modes: [[333, 0.050], [876, 0.041], [1610, 0.028]] },
  glass:    { top: 6600, grit: 6100, modes: [[742, 0.032], [1970, 0.048], [3140, 0.022]] },
  fabric:   { top: 880,  grit: 1260, modes: [] },
  flesh:    { top: 1300, grit: 1450, modes: [] }
};

// A band of noise with a soft attack and an exponential fall. Several short
// grains can share one buffer without scheduling separate browser timers.
function grain(out, at, lo, hi, gain, decay, rise = 0.0007) {
  const start = samples(at), end = Math.min(out.length, start + samples(decay * 7));
  const high = 1 - Math.exp(-2 * Math.PI * hi / rate), low = 1 - Math.exp(-2 * Math.PI * lo / rate);
  const fall = Math.exp(-1 / (rate * decay)), attack = 1 / (rate * rise);
  let a = 0, b = 0, c = 0;
  for (let i = start; i < end; i++) {
    a += high * (Math.random() * 2 - 1 - a);
    b += high * (a - b);
    c += low * (b - c);
    out[i] += (b - c) * gain * Math.min(1, (i - start) * attack);
    gain *= fall;
  }
}

function ring(out, at, hz, gain, decay) {
  const start = samples(at), end = Math.min(out.length, start + samples(decay * 7));
  const fall = Math.exp(-1 / (rate * decay)), w = 2 * Math.PI * hz / rate;
  for (let i = start; i < end; i++) {
    out[i] += gain * Math.sin((i - start) * w);
    gain *= fall;
  }
}

function resonate(out, mat, at, strength) {
  for (const [hz, decay] of mat.modes) {
    ring(out, at, hz * between(0.94, 1.06), strength, decay);
    strength *= 0.58;
  }
}

// The four edited heel/sole contacts are cut directly from listening choice C.
// A landing puts both feet down. A crawling knee should never sound like a heel.
function tread(out, mat, take, clip, land) {
  const k = 1 - Math.exp(-2 * Math.PI * mat.top / rate);
  const shoe = (index, start, level) => {
    const data = clip('step' + (index % 4 + 1)).data;
    let v = 0;
    for (let i = 0; i < data.length && start + i < out.length; i++) {
      v += k * (data[i] - v);
      out[start + i] += v * level;
    }
  };
  shoe(take, 0, 1);
  resonate(out, mat, 0.031, land ? 0.31 : 0.18);
  if (land) {
    shoe(take + 1, samples(between(0.03, 0.067)), 0.66);
    grain(out, 0.022, 48, 340, 3.8, 0.052, 0.008);
    grain(out, 0.074, 150, mat.grit, 0.48, 0.045, 0.014);
  }
}

// Randomly spaced fragments of trailing shoe noise overlap a cloth scrape.
// Gaps widen as the slide comes to a stop.
function scrape(out, mat, type, take, clip) {
  const slide = type === 'slide', jump = type === 'jump';
  const sole = clip('step' + (take + 1)).data;
  grain(out, 0, 85, jump ? 950 : 680, 1.4, slide ? 0.116 : 0.048, 0.012);
  for (let at = 0; at < out.length / rate - 0.05; at += between(0.014, 0.033) + at * 0.09) {
    const gain = (1 - at * rate / out.length) * between(0.45, 1);
    grain(out, at, 280, mat.grit, gain * 0.38, 0.021, 0.006);
    const start = samples(at), j = samples(between(0.093, 0.192)), len = samples(0.046);
    for (let i = 0; i < len; i++) out[start + i] += gain * sole[j + i] * Math.sin(Math.PI * i / len);
  }
  resonate(out, mat, 0.018, slide ? 0.072 : 0.038);
}

function strike(out, mat, surface, bounce) {
  const soft = surface === 'fabric' || surface === 'flesh';
  const hard = surface === 'glass' || surface === 'metal';
  grain(out, 0, 180, mat.grit, 1.7, bounce ? 0.008 : 0.004);
  grain(out, 0.001, 50, soft ? 560 : 1350, 2.4, soft ? 0.021 : 0.009);
  if (!soft) {
    resonate(out, mat, 0.001, hard ? 0.37 : 0.56);
    if (bounce) {
      // The safety lever rattles against the shell even on bare stone.
      ring(out, 0.001, between(970, 1140), 0.37, 0.012);
      grain(out, 0.011, 1150, 5100, 0.67, 0.005);
    } else {
      for (let i = 0; i < 4; i++) {
        const at = between(0.011, 0.038) + i * 0.036;
        grain(out, at, mat.grit * 0.22, mat.grit, 0.57 / (i + 1), between(0.003, 0.009));
      }
    }
  }
}

function shatter(out) {
  grain(out, 0, 140, 1230, 2.6, 0.023);
  grain(out, 0.003, 1500, 9200, 1.1, 0.038);
  // A short fracture, then fewer and smaller pieces as the pane settles.
  for (let i = 0; i < 26; i++) {
    const u = Math.random(), at = 0.014 + u * u * 0.62, gain = 0.48 * (1 - u * 0.73);
    const hz = between(1320, 4900);
    grain(out, at, hz * 0.6, hz * 1.7, gain, 0.009);
    ring(out, at, hz, gain * 0.68, between(0.006, 0.022));
    ring(out, at, hz * 1.57, gain * 0.24, 0.009);
  }
}

function blast(out) {
  // Crack, pressure, then the low rolling return. Leave the bright band
  // free for footsteps and the next warning once the first debris hits.
  grain(out, 0, 460, 8400, 1.05, 0.012);
  grain(out, 0.002, 110, 1850, 2.8, 0.064, 0.004);
  ring(out, 0.002, between(58, 68), 0.88, 0.063);
  grain(out, 0.016, 39, 320, 4.7, 0.227, 0.032);
  for (const at of [0.049, 0.103, 0.184, 0.302]) {
    grain(out, at * between(0.85, 1.15), 76, 860, 1.25 - at * 3, 0.061, 0.008);
  }
  for (let i = 0; i < 8; i++) grain(out, between(0.12, 0.69), 640, between(1450, 4500), 0.29, 0.012);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.32);
}

function crack(out) {
  // A flash grenade: one hard clap and the room's short answer. No fire, no
  // debris and no rolling low end, so it is never taken for a frag.
  grain(out, 0, 380, 6800, 1.5, 0.009);
  grain(out, 0.001, 150, 1700, 2.9, 0.026, 0.002);
  ring(out, 0.001, between(104, 122), 0.7, 0.036);
  grain(out, 0.018, 110, 900, 1.6, 0.075, 0.012);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.2);
}

function thump(out) {
  // A stun grenade: a deep push of air and a dull knock, darker than the flash
  // grenade's clap and with none of a frag's long roll.
  grain(out, 0, 330, 3000, 3.2, 0.018, 0.0015);
  ring(out, 0.001, between(72, 82), 1.0, 0.085);
  ring(out, 0.001, between(205, 235), 0.9, 0.04);
  grain(out, 0.008, 60, 480, 2.6, 0.085, 0.01);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.1);
}

const DURATION = { footstep: 0.32, land: 0.43, jump: 0.15, slide: 0.64, crawl: 0.28,
  impact: 0.24, nade_bounce: 0.22, glass: 0.78, explosion: 1.5, flash_bang: 0.62, stun_bang: 0.8 };

export function renderFoley(type, surface, take, clip) {
  const mat = MATERIAL[surface] || MATERIAL.concrete;
  const out = new Float32Array(samples(DURATION[type]));
  switch (type) {
    case 'land': case 'footstep': tread(out, mat, take, clip, type === 'land'); break;
    case 'slide': case 'crawl': case 'jump': scrape(out, mat, type, take, clip); break;
    case 'impact': case 'nade_bounce': strike(out, mat, surface, type === 'nade_bounce'); break;
    case 'glass': shatter(out); break;
    case 'explosion': blast(out); break;
    case 'flash_bang': crack(out); break;
    case 'stun_bang': thump(out); break;
  }
  // Match takes within a family by energy, with a ceiling on sharp contacts.
  let peak = 0, sum = 0;
  for (const v of out) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  const energy = type === 'explosion' ? 0.024 : type === 'flash_bang' || type === 'stun_bang' ? 0.012 : type === 'glass' ? 0.004 : 0.002;
  const gain = Math.min(0.98 / peak, Math.sqrt(energy * rate / sum));
  for (let i = 0; i < out.length; i++) out[i] *= gain * Math.min(1, (out.length - 1 - i) / (rate * 0.02));
  return out;
}
