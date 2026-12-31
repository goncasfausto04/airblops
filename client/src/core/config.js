/* --------------------------------------------------------------------------
 * Config — persisted settings and static game data
 * ------------------------------------------------------------------------ */
import { SERVER_MAPS } from '../../../shared/protocol.js';   // (not @shared: the server's tests load this file in Node)
import { U } from './utils.js';

const PROFILE_KEY = 'airblops_profile_v1';
const SETTINGS_KEY = 'airblops_settings_v3';
const OLD_SETTINGS_KEY = 'airblops_settings_v2';
/** Graphics settings: AUTO picks one from the GPU at boot (and lowers the resolution if a match runs slow). */
const QUALITIES = ['AUTO', 'HIGH', 'MEDIUM', 'LOW'];

/** User settings (persisted). */
const settings = {
  sensitivity: 1.0, fov: 80, volume: 0.8, ambience: 1, announcer: 1, quality: 'AUTO', music: true,
  invertY: false, showFps: false, fullscreen: false, keys: {}, keyNames: {}   // keys, keyNames: core/keybinds.js
};
/** Profile and last menu choices (persisted). mode: 'FFA' (free-for-all) | 'GG' (gun game) | 'ZM' (zombies) | 'AR' (arena 1v1). */
const profile = { name: 'Player_01', mode: 'FFA', players: 6, skill: 1, map: 'ponte' };

/** Physics & movement tuning shared by the player and bots. */
const PHYS = {
  gravity: 21, stepHeight: 0.56,
  playerRadius: 0.38, standHeight: 1.76, crouchHeight: 1.2, proneHeight: 0.68,
  eyeStand: 1.64, eyeCrouch: 1.08, eyeProne: 0.46, chestProne: 0.3, crawlMult: 0.22,
  walkSpeed: 6.0, sprintMult: 1.42, marathonMult: 1.46, crouchMult: 0.5, jumpSpeed: 7.6
};

/** Match rules. */
const MATCH = {
  duration: 360, limitFFA: 25,
  respawnPlayer: 3.2, respawnBot: 3.4,
  regenDelay: 4, regenRate: 28,
  streaks: { uav: 3, afterburner: 5, bombcar: 7, airstrike: 9 }
};

/*
 * Weapons. Fields:
 *   damage/damageMin over rangeStart..rangeEnd (linear fall-off), headMult,
 *   fireRate (s between shots), auto, magSize, reloadTime / reloadEmptyTime,
 *   spreadHip / spreadAds / spreadMove (radians), recoilKick / recoilSide,
 *   adsTime, adsFov, moveMult,
 *   sightY: its own sight's height above the bore (iron sights; the AWP's scope, the Kar98k's ACOG), for first-person ADS alignment,
 *   hip: first-person hip position [x, y, z], adsZ: eye-to-gun distance when aiming through an optic,
 *   ironZ: the same through its iron sights (closer: about 6 cm behind a rifle's peep, 17 cm behind a pistol's notch),
 *   audio: sound profile, stats: menu bars (0..100).
 * Thrown weapons (thrown: true) fly as projectiles at `speed` m/s and need no ammo.
 */
const WEAPONS = {
  m4a1: {
    id: 'm4a1', name: 'M4A1', slot: 1, category: 'Assault rifle', audio: 'rifle',
    damage: 30, damageMin: 22, rangeStart: 22, rangeEnd: 50, headMult: 1.8, fireRate: 0.082, auto: true,
    magSize: 30, reloadTime: 2.0, reloadEmptyTime: 2.45,
    spreadHip: 0.030, spreadAds: 0.0016, spreadMove: 0.028, recoilKick: 0.0105, recoilSide: 0.0055,
    adsTime: 0.20, adsFov: 56, moveMult: 0.97, sightY: 0.0705, hip: [0.128, -0.128, -0.255], adsZ: -0.155, ironZ: -0.12,
    stats: { damage: 62, rate: 78, range: 70, mobility: 72 }
  },
  aug: {
    id: 'aug', name: 'AUG', slot: 1, category: 'Bullpup rifle', audio: 'bullpup',
    damage: 31, damageMin: 23, rangeStart: 22, rangeEnd: 50, headMult: 1.8, fireRate: 0.088, auto: true,
    magSize: 30, reloadTime: 2.3, reloadEmptyTime: 2.8,
    spreadHip: 0.032, spreadAds: 0.0012, spreadMove: 0.030, recoilKick: 0.0085, recoilSide: 0.0040,
    adsTime: 0.22, adsFov: 56, moveMult: 0.96, sightY: 0.0705, hip: [0.13, -0.134, -0.27], adsZ: -0.155, ironZ: -0.13,
    stats: { damage: 60, rate: 72, range: 74, mobility: 70 }
  },
  scar: {
    id: 'scar', name: 'SCAR-H', slot: 1, category: 'Battle rifle', audio: 'scar',
    damage: 34, damageMin: 26, rangeStart: 28, rangeEnd: 60, headMult: 1.8, fireRate: 0.108, auto: true,
    magSize: 20, reloadTime: 2.15, reloadEmptyTime: 2.65,
    spreadHip: 0.034, spreadAds: 0.0013, spreadMove: 0.031, recoilKick: 0.0135, recoilSide: 0.0060,
    adsTime: 0.225, adsFov: 55, moveMult: 0.95, sightY: 0.0705, hip: [0.128, -0.130, -0.255], adsZ: -0.155, ironZ: -0.12,
    stats: { damage: 72, rate: 58, range: 78, mobility: 66 }
  },
  g3: {
    id: 'g3', name: 'G3', slot: 1, category: 'Battle rifle', audio: 'battle',
    damage: 42, damageMin: 34, rangeStart: 30, rangeEnd: 65, headMult: 1.8, fireRate: 0.12, auto: true,
    magSize: 20, reloadTime: 2.4, reloadEmptyTime: 3.0,
    spreadHip: 0.038, spreadAds: 0.0012, spreadMove: 0.034, recoilKick: 0.0175, recoilSide: 0.0075,
    adsTime: 0.25, adsFov: 54, moveMult: 0.94, sightY: 0.0460, hip: [0.13, -0.13, -0.265], adsZ: -0.155, ironZ: -0.15,
    stats: { damage: 78, rate: 52, range: 86, mobility: 60 }
  },
  mp5k: {
    id: 'mp5k', name: 'MP5K', slot: 1, category: 'Submachine gun', audio: 'smg',
    damage: 25, damageMin: 16, rangeStart: 12, rangeEnd: 30, headMult: 1.6, fireRate: 0.066, auto: true,
    magSize: 32, reloadTime: 1.75, reloadEmptyTime: 2.15,
    spreadHip: 0.024, spreadAds: 0.0035, spreadMove: 0.014, recoilKick: 0.0082, recoilSide: 0.0065,
    adsTime: 0.15, adsFov: 62, moveMult: 1.06, sightY: 0.0460, hip: [0.110, -0.116, -0.275], adsZ: -0.17, ironZ: -0.17,
    stats: { damage: 48, rate: 92, range: 42, mobility: 92 }
  },
  ump45: {
    id: 'ump45', name: 'UMP45', slot: 1, category: 'Heavy submachine gun', audio: 'ump',
    damage: 34, damageMin: 21, rangeStart: 13, rangeEnd: 34, headMult: 1.5, fireRate: 0.105, auto: true,
    magSize: 25, reloadTime: 1.9, reloadEmptyTime: 2.35,
    spreadHip: 0.026, spreadAds: 0.0028, spreadMove: 0.018, recoilKick: 0.0112, recoilSide: 0.0050,
    adsTime: 0.17, adsFov: 60, moveMult: 1.02, sightY: 0.0610, hip: [0.114, -0.122, -0.275], adsZ: -0.165, ironZ: -0.125,
    stats: { damage: 66, rate: 62, range: 48, mobility: 84 }
  },
  bizon: {
    id: 'bizon', name: 'PP-Bizon', slot: 1, category: 'Submachine gun', audio: 'bizon',
    damage: 26, damageMin: 17, rangeStart: 14, rangeEnd: 34, headMult: 1.6, fireRate: 0.084, auto: true,
    magSize: 64, reloadTime: 2.4, reloadEmptyTime: 2.95,
    spreadHip: 0.026, spreadAds: 0.003, spreadMove: 0.018, recoilKick: 0.0070, recoilSide: 0.0050,
    adsTime: 0.18, adsFov: 62, moveMult: 1.02, sightY: 0.0480, hip: [0.118, -0.12, -0.27], adsZ: -0.16, ironZ: -0.13,
    stats: { damage: 50, rate: 74, range: 48, mobility: 82 }
  },
  m249: {
    id: 'm249', name: 'M249', slot: 1, category: 'Light machine gun', audio: 'lmg',
    damage: 28, damageMin: 22, rangeStart: 24, rangeEnd: 55, headMult: 1.6, fireRate: 0.074, auto: true,
    magSize: 100, reloadTime: 4.2, reloadEmptyTime: 4.6,
    spreadHip: 0.048, spreadAds: 0.0045, spreadMove: 0.04, recoilKick: 0.0100, recoilSide: 0.0080,
    adsTime: 0.32, adsFov: 58, moveMult: 0.88, sightY: 0.0770, hip: [0.135, -0.142, -0.27], adsZ: -0.16, ironZ: -0.135,
    stats: { damage: 58, rate: 84, range: 76, mobility: 40 }
  },
  negev: {
    id: 'negev', name: 'Negev', slot: 1, category: 'Light machine gun', audio: 'negev',
    damage: 24, damageMin: 18, rangeStart: 20, rangeEnd: 48, headMult: 1.6, fireRate: 0.063, auto: true,
    magSize: 150, reloadTime: 5.2, reloadEmptyTime: 5.6,
    spreadHip: 0.054, spreadAds: 0.0058, spreadMove: 0.044, recoilKick: 0.0094, recoilSide: 0.0092,
    adsTime: 0.36, adsFov: 58, moveMult: 0.84, sightY: 0.0760, hip: [0.135, -0.142, -0.27], adsZ: -0.16, ironZ: -0.135,
    stats: { damage: 47, rate: 95, range: 68, mobility: 34 }
  },
  awp: {
    id: 'awp', name: 'AWP', slot: 1, category: 'Sniper rifle', audio: 'sniper', isSniper: true, boltAction: true,
    damage: 115, damageMin: 105, rangeStart: 40, rangeEnd: 90, headMult: 2.5, fireRate: 1.25, auto: false,
    magSize: 5, reloadTime: 2.9, reloadEmptyTime: 3.2,
    spreadHip: 0.085, spreadAds: 0.0, spreadMove: 0.06, recoilKick: 0.045, recoilSide: 0.01,
    adsTime: 0.30, adsFov: 17, moveMult: 0.90, sightY: 0.0570, hip: [0.132, -0.135, -0.27], adsZ: -0.2,
    stats: { damage: 100, rate: 14, range: 100, mobility: 50 }
  },
  kar98k: {
    id: 'kar98k', name: 'Kar98k', slot: 1, category: 'Bolt-action rifle', audio: 'boltrifle', boltAction: true, clipReload: true,
    // a chest shot kills every body (the heavy one has 130 health) at any range, an arm or a leg alone (limbMult) none;
    // suppressed only up close: a light body to about 56 m, a regular one 43 m, a sturdy one 30 m, a heavy one never
    damage: 130, damageMin: 130, limbMult: 0.6, suppressedDamage: [112, 84], rangeStart: 35, rangeEnd: 80, headMult: 2, fireRate: 1.1, auto: false,
    magSize: 5, reloadTime: 2.7, reloadEmptyTime: 2.7,
    spreadHip: 0.05, spreadAds: 0.0006, spreadMove: 0.045, recoilKick: 0.036, recoilSide: 0.008,
    // its own sight is a 4x ACOG (75% of the AWP scope's zoom, like EFFECTS.acog), the eye close behind it (adsZ); other sights undo it (noAcog in shared/attachments.js)
    adsTime: 0.32, adsFov: 22.5, moveMult: 0.98, sightY: 0.0665, hip: [0.128, -0.128, -0.255], adsZ: 0.003,
    stats: { damage: 100, rate: 17, range: 100, mobility: 68 }
  },
  m870: {
    id: 'm870', name: 'M870', slot: 1, category: 'Shotgun', audio: 'shotgun', pellets: 9, shellReload: true, pumpAction: true,
    damage: 24, damageMin: 7, rangeStart: 9, rangeEnd: 24, headMult: 1.35, fireRate: 0.82, auto: false,
    magSize: 7, reloadTime: 0.48, reloadEmptyTime: 0.48,
    spreadHip: 0.052, spreadAds: 0.036, spreadMove: 0.01, recoilKick: 0.042, recoilSide: 0.01,
    adsTime: 0.2, adsFov: 64, moveMult: 1.0, sightY: 0.0390, hip: [0.125, -0.125, -0.245], adsZ: -0.23, ironZ: -0.136,
    stats: { damage: 100, rate: 22, range: 30, mobility: 78 }
  },
  spas12: {
    id: 'spas12', name: 'SPAS-12', slot: 1, category: 'Auto shotgun', audio: 'autoshotgun', pellets: 8, shellReload: true, boltTravel: 0.042,
    damage: 19, damageMin: 5, rangeStart: 7, rangeEnd: 20, headMult: 1.3, fireRate: 0.3, auto: false,
    magSize: 8, reloadTime: 0.46, reloadEmptyTime: 0.46,
    spreadHip: 0.06, spreadAds: 0.046, spreadMove: 0.012, recoilKick: 0.036, recoilSide: 0.013,
    adsTime: 0.23, adsFov: 64, moveMult: 0.97, sightY: 0.0390, hip: [0.125, -0.125, -0.245], adsZ: -0.23, ironZ: -0.136,
    stats: { damage: 90, rate: 48, range: 24, mobility: 68 }
  },
  deagle: {
    id: 'deagle', name: 'Desert Eagle', slot: 2, category: 'Heavy pistol', audio: 'magnum', pistol: true,
    damage: 56, damageMin: 40, rangeStart: 16, rangeEnd: 40, headMult: 2.2, fireRate: 0.30, auto: false,
    magSize: 7, reloadTime: 1.85, reloadEmptyTime: 2.15,
    spreadHip: 0.026, spreadAds: 0.0026, spreadMove: 0.02, recoilKick: 0.038, recoilSide: 0.012,
    adsTime: 0.15, adsFov: 66, moveMult: 1.04, sightY: 0.0380, hip: [0.09, -0.078, -0.36], adsZ: -0.34, ironZ: -0.24,
    stats: { damage: 84, rate: 30, range: 58, mobility: 88 }
  },
  usp: {
    id: 'usp', name: 'USP', slot: 2, category: 'Pistol', audio: 'pistol', pistol: true,
    damage: 34, damageMin: 26, rangeStart: 17, rangeEnd: 42, headMult: 2.1, fireRate: 0.14, auto: false,
    magSize: 12, reloadTime: 1.55, reloadEmptyTime: 1.85,
    spreadHip: 0.018, spreadAds: 0.0022, spreadMove: 0.014, recoilKick: 0.018, recoilSide: 0.006,
    adsTime: 0.13, adsFov: 68, moveMult: 1.06, sightY: 0.0335, hip: [0.088, -0.075, -0.35], adsZ: -0.33, ironZ: -0.23,
    stats: { damage: 54, rate: 56, range: 58, mobility: 92 }
  },
  glock: {
    id: 'glock', name: 'Glock 17', slot: 2, category: 'Light pistol', audio: 'glock', pistol: true,
    damage: 26, damageMin: 18, rangeStart: 12, rangeEnd: 30, headMult: 2, fireRate: 0.11, auto: false,
    magSize: 17, reloadTime: 1.4, reloadEmptyTime: 1.7,
    spreadHip: 0.020, spreadAds: 0.0028, spreadMove: 0.012, recoilKick: 0.014, recoilSide: 0.006,
    adsTime: 0.12, adsFov: 68, moveMult: 1.08, sightY: 0.0285, hip: [0.088, -0.075, -0.35], adsZ: -0.33, ironZ: -0.23,
    stats: { damage: 44, rate: 70, range: 40, mobility: 96 }
  },
  fiveseven: {
    id: 'fiveseven', name: 'Five-seveN', slot: 2, category: 'High-velocity pistol', audio: 'fiveseven', pistol: true,
    damage: 28, damageMin: 25, rangeStart: 24, rangeEnd: 55, headMult: 2, fireRate: 0.125, auto: false,
    magSize: 20, reloadTime: 1.6, reloadEmptyTime: 1.95,
    spreadHip: 0.021, spreadAds: 0.0018, spreadMove: 0.015, recoilKick: 0.012, recoilSide: 0.005,
    adsTime: 0.14, adsFov: 67, moveMult: 1.06, sightY: 0.031, hip: [0.088, -0.075, -0.35], adsZ: -0.33, ironZ: -0.23,
    stats: { damage: 46, rate: 62, range: 68, mobility: 92 }
  },
  // Zombies only: the loot crate's wonder weapon. Slow glowing bolts (boltSpeed m/s) that hurt what
  // they hit when they get there and burst round it (splash), the shooter too when it's too close
  // (selfRadius, selfDamage); the damage is meant for zombies (no fall-off), never seen in free-for-all
  zephyr: {
    id: 'zephyr', name: 'Zephyr', slot: 2, category: 'Ion pistol', audio: 'ion', pistol: true, energy: true,
    damage: 800, headMult: 1.5, boltSpeed: 60, splash: { radius: 3.2, damage: 450, selfRadius: 2, selfDamage: 35 },
    fireRate: 0.22, auto: false, magSize: 20, reloadTime: 2.3, reloadEmptyTime: 2.6,
    spreadHip: 0.02, spreadAds: 0.0025, spreadMove: 0.016, recoilKick: 0.026, recoilSide: 0.007,
    adsTime: 0.15, adsFov: 66, moveMult: 1.02, sightY: 0.083, hip: [0.088, -0.082, -0.35], adsZ: -0.33, ironZ: -0.195,
    stats: { damage: 100, rate: 46, range: 80, mobility: 88 }
  },
  m9: {
    id: 'm9', name: 'M9 bayonet', slot: 3, category: 'Melee', audio: 'knife', isMelee: true, suppressed: true,
    damage: 55, heavyDamage: 100, backstabDamage: 200, fireRate: 0.42, heavyRate: 0.85, range: 2.6,
    magSize: 0, auto: false, moveMult: 1.1, spreadHip: 0, spreadAds: 0, spreadMove: 0, recoilKick: 0, recoilSide: 0,
    adsTime: 0.2, adsFov: 80, sightY: 0, hip: [0.125, -0.108, -0.33], adsZ: -0.3,
    stats: { damage: 70, rate: 50, range: 5, mobility: 100 }
  },
  // Cheat weapon (type "ninja" in free-for-all): thrown stars, one hit kills, never runs out
  shuriken: {
    id: 'shuriken', name: 'Shuriken', slot: 4, category: 'Thrown', audio: 'knife', thrown: true, suppressed: true,
    damage: 999, speed: 46, fireRate: 0.26, magSize: 0, auto: true, moveMult: 1.1,
    spreadHip: 0, spreadAds: 0, spreadMove: 0, recoilKick: 0, recoilSide: 0,
    adsTime: 0.2, adsFov: 80, sightY: 0, hip: [0.12, -0.07, -0.34], adsZ: -0.34,
    stats: { damage: 100, rate: 70, range: 60, mobility: 100 }
  }
};

const load = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage blocked */ } };

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

(function restore() {
  const p = load(PROFILE_KEY);
  if (p) {
    const name = typeof p.name === 'string' ? p.name : p.playerName;   // older saves used playerName
    if (typeof name === 'string' && name.trim()) profile.name = name.trim().slice(0, 16);
    if (['GG', 'ZM', 'AR'].includes(p.mode)) profile.mode = p.mode;   // anything else (an old 'TDM' too) is free-for-all
    if ([4, 6, 8].includes(p.players)) profile.players = p.players;
    if ([0.75, 1, 1.3].includes(p.skill)) profile.skill = p.skill;
    if (SERVER_MAPS.includes(p.map)) profile.map = p.map;   // the last map picked
  }
  // (v2 had only HIGH, the default, and PERF: a v2 PERF was a choice, a v2 HIGH most likely not)
  const old = load(SETTINGS_KEY) ? null : load(OLD_SETTINGS_KEY);
  const s = old ? { ...old, quality: old.quality === 'PERF' ? 'LOW' : 'AUTO' } : load(SETTINGS_KEY);
  if (s) {
    if (typeof s.sensitivity === 'number') settings.sensitivity = U.clamp(s.sensitivity, 0.2, 3);
    if (typeof s.fov === 'number') settings.fov = U.clamp(s.fov, 65, 105);
    for (const key of ['volume', 'ambience', 'announcer']) {
      if (typeof s[key] === 'number') settings[key] = U.clamp(s[key], 0, 1);
    }
    if (QUALITIES.includes(s.quality)) settings.quality = s.quality;
    if (typeof s.music === 'boolean') settings.music = s.music;
    if (typeof s.invertY === 'boolean') settings.invertY = s.invertY;
    if (typeof s.showFps === 'boolean') settings.showFps = s.showFps;
    if (typeof s.fullscreen === 'boolean') settings.fullscreen = s.fullscreen;
    if (isObject(s.keys)) settings.keys = s.keys;   // (Keybinds checks each one)
    if (isObject(s.keyNames)) Object.entries(s.keyNames).forEach(([k, v]) => { if (typeof v === 'string' && v && v.length <= 2) settings.keyNames[k] = v; });
  }
})();

/** Damage at a given range with linear fall-off. */
function damageAt(wep, dist) {
  if (!wep.damageMin || dist <= wep.rangeStart) return wep.damage;
  if (dist >= wep.rangeEnd) return wep.damageMin;
  return U.lerp(wep.damage, wep.damageMin, (dist - wep.rangeStart) / (wep.rangeEnd - wep.rangeStart));
}

export const Config = {
  settings, profile, PHYS, MATCH, WEAPONS, damageAt,
  saveProfile: () => save(PROFILE_KEY, profile),
  saveSettings: () => save(SETTINGS_KEY, settings)
};
