/* ==========================================================================
 * Viewmodel — first-person weapon presentation
 * --------------------------------------------------------------------------
 * Rendered in its own scene/camera on top of the world (no wall clipping).
 * Reads the player's weapon state (timers, flags) and turns it into motion:
 * hip/ADS blend, bob, mouse sway, sprint & slide poses, recoil springs, draw,
 * reload (mag out/in, shell-by-shell), bolt & pump cycling, pistol slide, knife
 * slashes and flips, grenade throw dip, shuriken throws. It never changes gameplay state
 * (the only exception is decaying the player's mouse-sway values).
 *
 * API
 *   init(vmScene, vmCamera)
 *   equip(weaponId, look)        build the weapon (look: its skin and attachments; default the Armoury's skin) + hands; returns the model
 *   update(dt, player, wep, speedH, camera)   animate + lighting + viewmodel FOV
 *   fire(wep)                    recoil kick, muzzle flash, shell (non bolt/pump)
 *   ejectShell(kind)             'rifle' | 'pistol' | 'sniper' | 'shell'
 *   rack()                       jolt used when chambering after an empty reload
 *   land(impact)                 landing bounce
 *   muzzleWorld(camera, out)     muzzle position in world space (tracers)
 *   setVisible(v), visible()
 * ========================================================================== */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Effects } from '../effects/effects.js';
import { Armoury } from '../match/armoury.js';
import { Ion } from './ion.js';
import { Reload } from './reload.js';
import { poseArm } from '../weapons/hands.js';
import { Weapons } from '../weapons/index.js';
import { isMk2, wakeMk2 } from '../weapons/skins.js';
import { World } from '../world/index.js';

let scene = null, camera = null, root = null, key = null, rim = null;
let model = null, parts = {};
// Scale each response to the old 60 Hz peak. An impulse of 1 now peaks at 1 / (k * e).
const spring = (k, gain) => ({ k, gain, x: 0, v: 0 });
const springs = { kz: spring(22, 0.301), kr: spring(20, 0.369), kroll: spring(18, 0.429), ky: spring(14, 0.561) };
const VMS = { pos: new THREE.Vector3(), rot: new THREE.Vector3(), sprint: 0, slide: 0, inited: false };
/** Recoil impulses per sound profile: [push back, muzzle rise]. */
/** The steepest muzzle-down pitch a pose may reach (radians; see the end of animate()). */
const MAX_DIP = 0.45;
const KICK = { rifle: [0.5, 2.0], bullpup: [0.42, 1.6], battle: [0.66, 2.7], scar: [0.62, 2.4], smg: [0.38, 1.6], ump: [0.46, 1.8], bizon: [0.4, 1.4], lmg: [0.5, 1.9], negev: [0.44, 1.6], sniper: [1.5, 6.5], boltrifle: [1.35, 5.2], shotgun: [1.4, 6.0], autoshotgun: [1.15, 4.6], magnum: [1.2, 8.0], pistol: [0.6, 3.6], glock: [0.5, 2.8], fiveseven: [0.45, 2.5], ion: [0.8, 4.6] };
const _e = new THREE.Euler();
const PUMP = 0.064;   // the M870's pump travel: its rear stops just short of the receiver (models/m870.js)
const SWING = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };   // knife swing offsets, unsmoothed
const _v = new THREE.Vector3(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
let flashT = 0, sunT = 0, sunVis = 1, sunSmooth = null;

function init(vmScene, vmCamera) {
  scene = vmScene; camera = vmCamera;
  scene.environment = World.getEnv();
  // Lit by the air round the player's eyes, as the world is (its camera stands in this scene's origin)
  scene.onBeforeRender = () => World.lightFrom(S.three.camera, 0.25);
  if (!S.three.renderer.capabilities.isWebGL2) scene.add(new THREE.HemisphereLight(0xdfeaff, 0x3a3630, 0.35));
  key = new THREE.DirectionalLight(0xffffff, 1); scene.add(key);
  rim = new THREE.DirectionalLight(0xbcd8ff, 0.12); rim.position.set(-1, 0.6, 1); scene.add(rim);
  root = new THREE.Group(); scene.add(root);
  Effects.initFirstPerson(scene);
}

function equip(weaponId, look = Armoury.look(weaponId)) {
  if (model) root.remove(model);
  model = Weapons.build(weaponId, true, look);
  parts = model.userData.parts;
  Reload.init(weaponId, parts, model.userData.info.hands);
  Ion.init(parts);
  if (Config.WEAPONS[weaponId].shellReload && parts.leftHand) {
    const shell = new THREE.Group();
    const body = new THREE.Mesh(Assets.cylGeo(0.0098, 0.0098, 0.05, 12), Assets.gun.shellRed);
    const base = new THREE.Mesh(Assets.cylGeo(0.0102, 0.0102, 0.012, 12), Assets.gun.brass); base.position.y = -0.031;
    shell.add(body, base); shell.rotation.x = -Math.PI / 2;
    shell.visible = false; model.add(shell); parts.handShell = shell;
  }
  // Knife: the right hand holds the grip, so remember where the hand sits relative to the knife
  if (parts.knifeRoot && parts.rightHand) {
    parts.knifeRoot.updateMatrix(); parts.rightHand.updateMatrix();
    parts.handRel = parts.knifeRoot.matrix.clone().invert().multiply(parts.rightHand.matrix);
  }
  root.add(model);
  if (isMk2(weaponId, look)) wakeMk2();
  VMS.inited = false;
  flashT = 0;
  return model;
}

function fire(wep) {
  const [kz, kr] = KICK[wep.audio] || KICK.rifle;
  const k = 1 - S.player.adsProgress * 0.45;
  springs.kz.v += kz * k; springs.kr.v += kr * k; springs.kroll.v += (Math.random() - 0.5) * kr * 0.6;
  if (parts.flash) {
    parts.flash.visible = true;
    parts.flash.rotation.z = Math.random() * Math.PI;
    parts.flash.scale.setScalar(0.8 + Math.random() * 0.5);
    flashT = wep.energy ? 0.07 : 0.045;
  }
  if (wep.energy) Ion.fire();
  if (!wep.boltAction && !wep.pumpAction && !wep.isMelee && !wep.energy) {
    ejectShell(wep.pistol ? 'pistol' : wep.pellets ? 'shell' : 'rifle');
  }
}

function ejectShell(kind) {
  if (!parts.ejector) return;
  model.updateMatrixWorld(true);
  parts.ejector.getWorldPosition(_v);
  Effects.ejectShell(_v, kind);
  // The brass flies in camera space. Approximate its landing with the floor
  // under the player, thinning automatic fire so it doesn't bury footsteps.
  if (kind !== 'rifle' || Math.random() < 0.35) {
    Sfx.play('shell_drop', { kind, surface: World.floorSurface(S.player.pos), delay: 0.47 + Math.random() * 0.1 });
  }
}

function rack() { springs.kz.v += 0.4; springs.kr.v -= 1.2; }
function land(impact) { springs.ky.v -= Math.min(0.6, impact); }

function muzzleWorld(cam, out) {
  if (!parts.muzzle) return out.copy(cam.position);
  model.updateMatrixWorld(true);
  parts.muzzle.getWorldPosition(out);
  return cam.localToWorld(out);
}

function setVisible(v) { if (model) model.visible = v; }
const visible = () => !!(model && model.visible);

/** Exact critically damped response toward 0, stable even at the 50 ms frame cap. */
function step(s, dt) {
  const b = s.v + s.k * s.x, decay = Math.exp(-s.k * dt);
  s.x = (s.x + b * dt) * decay;
  s.v = (s.v - s.k * b * dt) * decay;
  return s.x * s.gain;
}

/** Key light follows the sun direction relative to the camera and dims in shade. */
function updateLighting(dt, cam) {
  sunT -= dt;
  if (sunT <= 0) {
    // At a doorway the gun can catch the light before the eyes do.
    sunT = 0.1;
    _v.set(0.1, -0.18, -0.45).applyQuaternion(cam.quaternion).add(cam.position);
    sunVis = (World.sunVisible(cam.position) + World.sunVisible(_v)) * 0.5;
    sunSmooth ??= sunVis;
  }
  sunSmooth = U.lerp(sunSmooth, sunVis, 1 - Math.exp(-5 * dt));
  key.position.copy(World.SUN_DIR).applyQuaternion(_q.copy(cam.quaternion).invert());
  // (the world's own sun, or moon in zombies, and a touch of light from behind so a dark gun keeps its shape)
  const sun = World.sun();
  if (scene.environment !== World.getEnv()) scene.environment = World.getEnv();
  key.color.copy(sun.color); key.intensity = sun.intensity * sunSmooth;
  rim.intensity = World.mood() === 'night' ? 0.06 : 0.12;
}

// Aiming through iron sights narrows the viewmodel's view (and ironZ brings the eye to a cheek weld), so the
// sight picture fills the screen as it does looking through real ones; the centre, the aim point, stays put.
const IRON_FOV = 36;

function update(dt, pl, wep, speedH, cam) {
  if (!model) return;
  if (flashT > 0) {
    flashT -= dt;
    if (wep.energy && parts.flash) { parts.flash.rotation.z -= dt * 22; parts.flash.scale.multiplyScalar(1 + dt * 6); }   // the swirl turns and opens
    if (flashT <= 0 && parts.flash) parts.flash.visible = false;
  }
  const vmFov = U.lerp(58, wep.ironZ ? IRON_FOV : 50, U.smooth(pl.adsProgress));
  if (Math.abs(camera.fov - vmFov) > 0.01) { camera.fov = vmFov; camera.updateProjectionMatrix(); }
  updateLighting(dt, cam);
  Ion.update(dt, pl, wep.magSize);
  animate(dt, pl, wep, speedH);
}

/** Pose the weapon and its animated parts from the player's state (pl). */
function animate(dt, pl, wep, speedH) {
  const now = U.now();
  const ap = U.smooth(pl.adsProgress);
  const hip = wep.hip;
  let px = U.lerp(hip[0], 0, ap), py = U.lerp(hip[1], -wep.sightY, ap), pz = U.lerp(hip[2], wep.ironZ || wep.adsZ, ap);
  let rx = 0, ry = 0, rz = 0;
  const inv = 1 - ap * 0.88;
  if (wep.isMelee) { rx += 1.26; ry += 0.73; rz += 0.76; }
  if (wep.thrown) { rx += 0.1; ry -= 0.25; rz += 0.15; }
  // idle breathing
  px += Math.sin(now * 1.3) * 0.0011 * inv; py += Math.sin(now * 1.9) * 0.0014 * inv; rx += Math.sin(now * 1.6) * 0.004 * inv;
  // walking bob
  if (speedH > 0) {
    const k = Math.min(1, speedH / 6) * inv;
    px += Math.sin(pl.bobPhase) * 0.008 * k;
    py -= Math.abs(Math.cos(pl.bobPhase)) * 0.007 * k;
    rz += Math.sin(pl.bobPhase) * 0.014 * k;
    ry += Math.cos(pl.bobPhase) * 0.008 * k;
  }
  // sprint / slide poses
  VMS.sprint = U.lerp(VMS.sprint, pl.sprinting ? 1 : 0, Math.min(1, dt * 9));
  VMS.slide = U.lerp(VMS.slide, pl.sliding ? 1 : 0, Math.min(1, dt * 9));
  const sp = VMS.sprint;
  if (sp > 0.001) {
    const w1 = Math.sin(pl.bobPhase * 2) * 0.03 * sp, w2 = Math.cos(pl.bobPhase) * 0.05 * sp;
    if (wep.pistol) {
      // low ready: muzzle a little down and canted in, the gun lowered and away so the forearms stay
      // below the view (the pose turns about the trigger, so a steep muzzle dip swings the arms up
      // into the camera), pumping with each stride
      const pump = Math.sin(pl.bobPhase) * sp, lift = Math.abs(Math.cos(pl.bobPhase)) * sp;
      px -= 0.02 * sp - 0.012 * pump; py -= 0.07 * sp + 0.014 * lift; pz -= 0.04 * sp;
      rx -= 0.28 * sp - 0.06 * pump; ry += 0.32 * sp + 0.05 * pump; rz -= 0.35 * sp + 0.05 * pump;
    }
    else if (wep.isMelee || wep.thrown) { py += 0.015 * sp; rx += 0.2 * sp + w1; }
    else { px -= 0.065 * sp; py += 0.012 * sp; pz += 0.035 * sp; rx += 0.16 * sp + w1; ry += 0.62 * sp + w2; rz -= 0.34 * sp; }
  }
  rz += VMS.slide * 0.26; px -= VMS.slide * 0.02;
  rz += pl.crouchAmt * 0.035 * inv;
  // mouse sway (inertia)
  const decay = Math.exp(-10 * dt);
  pl.swayX *= decay; pl.swayY *= decay;
  px += pl.swayX * 0.5 * inv; py += pl.swayY * 0.4 * inv;
  ry += pl.swayX * 2.0 * (1 - ap * 0.6); rx += pl.swayY * 1.6 * (1 - ap * 0.6);
  py += U.clamp(-pl.vel.y * 0.0022, -0.02, 0.025) * inv;
  // draw
  if (pl.drawTimer > 0) { const d = U.smooth(pl.drawTimer / pl.drawDur); py -= d * 0.2; rx -= d * 0.85; px += d * 0.04; rz += d * 0.2; }
  // throw grenade (gun dips out)
  if (pl.throwT > 0) { const k = Math.sin((1 - pl.throwT / 0.52) * Math.PI); py -= 0.24 * k; rx -= 0.7 * k; px += 0.03 * k; }

  // ---- part animation ----
  const P = parts;
  const resetPart = (o) => { if (o && o.userData.base) { o.position.copy(o.userData.base.pos); o.rotation.copy(o.userData.base.rot); } };
  ['mag', 'cover', 'charge', 'bolt', 'pump', 'slide', 'knifeRoot', 'star'].forEach(k => resetPart(P[k]));
  const lb = P.leftBase, rb = P.rightBase;
  if (P.leftHand) { P.leftHand.position.copy(lb.pos); P.leftHand.quaternion.copy(lb.quat); }
  if (P.rightHand) { P.rightHand.position.copy(rb.pos); P.rightHand.quaternion.copy(rb.quat); }
  if (P.reload) {
    P.leftHand.children[0].geometry = lb.geometry;
    P.rightHand.children[0].geometry = rb.geometry;
    lb.direction.copy(lb.forearm);
    rb.direction.copy(rb.forearm);
  }
  let armDrop = 0;   // lowers the support elbow while a reload tilts the gun

  if (pl.reloading && !wep.shellReload && P.mag) {
    const p = 1 - pl.reloadTimer / pl.reloadDuration;
    const tilt = U.smooth(U.seg(p, 0, 0.16)) * (1 - U.smooth(U.seg(p, 0.82, 1)));
    // the tilt turns the gun about the trigger and would lift the support arm flat across the bottom
    // of the view (its open end showing at the edge): the elbow drops instead
    armDrop = tilt * (P.cover ? 0.125 : 0.045);
    const bullpup = P.reload.id === 'aug';
    rz -= (bullpup ? 0.65 : wep.pistol ? 0.42 : 0.46) * tilt;
    // Turn the rear well into view, then square up for the forward handle.
    const forward = bullpup ? U.smooth(U.seg(p, 0.6, 0.76)) : 0;
    const turn = bullpup ? 0.84 - 0.36 * forward : 0.19;
    armDrop += 0.095 * forward * tilt;
    ry += turn * tilt;
    rx += (bullpup ? 0.075 : 0.16) * tilt;
    px -= (bullpup ? 0.095 : 0.02) * tilt;
    py += (wep.pistol ? 0.086 : P.cover ? 0.076 : 0.105) * tilt;
    pz -= (bullpup ? 0.22 - 0.055 * forward : 0.093) * tilt;
    Reload.magazine(P, pl, p, wep.pistol);
  }
  if (P.clip) P.clip.visible = false;
  if (pl.reloading && wep.clipReload && P.clip) {
    // muzzle up and the open top turned to the eyes, where the clip goes in
    const p = 1 - pl.reloadTimer / pl.reloadDuration;
    const tilt = U.smooth(U.seg(p, 0, 0.14)) * (1 - U.smooth(U.seg(p, 0.86, 1)));
    rz += 0.2 * tilt; rx += 0.1 * tilt; ry += 0.1 * tilt;
    px -= 0.03 * tilt; py -= 0.012 * tilt; pz -= 0.06 * tilt;
    Reload.clip(P, p);
  }
  if (P.handShell) P.handShell.visible = false;
  if (wep.shellReload && pl.reloading) {
    const tilt = Reload.shell(P, pl);
    rz -= 0.6 * tilt; ry += 0.15 * tilt; rx += 0.08 * tilt;
    py += 0.075 * tilt; px -= 0.025 * tilt; pz -= 0.06 * tilt;
  }
  if (pl.action === 'bolt' && P.bolt) {
    const t = pl.actionT / pl.actionDur;
    Reload.cycleBolt(P, t);
    const act = U.smooth(U.seg(t, 0, 0.12)) * (1 - U.smooth(U.seg(t, 0.82, 1)));
    rz += 0.14 * act; py -= 0.012 * act; rx += 0.04 * act; px -= 0.01 * act;
  }
  if (pl.action === 'pump' && P.pump) {
    const t = pl.actionT / pl.actionDur;
    const off = U.smooth(U.seg(t, 0.1, 0.4)) - U.smooth(U.seg(t, 0.45, 0.78));
    P.pump.position.z += off * PUMP;
    if (P.leftHand) P.leftHand.position.z += off * PUMP;
    rx -= 0.05 * off; pz += 0.012 * off;
  }
  if (P.slide) {   // a pistol's slide, or the SPAS-12's bolt
    const lock = wep.pistol && pl.reloading && pl.reloadEmpty
      ? 1 - U.smooth(U.seg(1 - pl.reloadTimer / pl.reloadDuration, 0.74, 0.77))
      : Number(pl.slideLocked);
    P.slide.position.z += (wep.boltTravel || 0.027) * Math.max(pl.slideKick, lock);
  }
  const sw = SWING; sw.x = sw.y = sw.z = sw.rx = sw.ry = sw.rz = 0;
  if (wep.isMelee && P.knifeRoot) {
    P.knifeRoot.rotation.set(0, 0, 0);
    if (pl.meleeTimer > 0) {
      const t = 1 - pl.meleeTimer / pl.meleeDur;
      // Swings write sw: offsets added after the base pose's smoothing (which would blunt a 0.1 s cut),
      // turning about the camera's axes at the fist (rz lays the blade over to the left, ry < 0 turns
      // the point forward)
      if (!pl.meleeHeavy) {
        // Slash: cock out to one side, then cut across the crosshair, lunging forward through the
        // middle of the sweep (the hit lands at t 0.31), and come back. Forehand right to left;
        // the backhand (side -1) reaches across and cuts back to the right.
        const fore = (pl.meleeSide || 1) > 0;
        const a = U.smooth(U.seg(t, 0, 0.12)), b = U.smooth(U.seg(t, 0.12, 0.4)), c = U.smooth(U.seg(t, 0.52, 1));
        const wind = a * (1 - b), cut = b * (1 - c), lunge = Math.sin(Math.PI * b) * (1 - c);
        const W = fore ? [0.05, 0.06, -0.4, 0.15] : [-0.12, 0.05, 0.75, -0.1];    // x, y, rz, ry
        const C = fore ? [-0.16, 0.0, 0.7, -0.2] : [0.08, 0.0, -1.3, 0.1];
        sw.x = W[0] * wind + C[0] * cut; sw.y = W[1] * wind + C[1] * cut + 0.035 * lunge; sw.z = 0.03 * wind - 0.03 * cut - 0.12 * lunge;
        sw.rz = W[2] * wind + C[2] * cut; sw.ry = W[3] * wind + C[3] * cut - 0.25 * lunge;
      } else {
        // Stab: draw the fist back, then drive it straight at the crosshair with the wrist cocked so
        // the point leads (the hit lands at t 0.37), hold a moment and pull back
        const a = U.smooth(U.seg(t, 0, 0.26)), b = U.smooth(U.seg(t, 0.26, 0.42)), c = U.smooth(U.seg(t, 0.58, 1));
        const back = a * (1 - b), thrust = b * (1 - c);
        sw.x = 0.015 * back - 0.07 * thrust; sw.y = 0.02 * back + 0.035 * thrust; sw.z = 0.05 * back - 0.22 * thrust;
        sw.rx = 0.1 * back - 0.25 * thrust; sw.ry = -0.15 * thrust; sw.rz = -0.1 * back;
        P.knifeRoot.rotation.x = 0.2 * back - 0.6 * thrust;   // ulnar deviation: the point drops forward
      }
    } else if (pl.inspectTimer > 0) {
      // Inspect: bring the knife up, roll the wrist to show one flat, then the other, then tip the point
      // up to look along the edge, and back down
      const t = 1 - pl.inspectTimer / 1.2;
      const act = U.smooth(U.seg(t, 0, 0.12)) * (1 - U.smooth(U.seg(t, 0.85, 1)));
      px -= 0.06 * act; py += 0.045 * act; rx += 0.3 * act; ry -= 0.3 * act;
      P.knifeRoot.rotation.z = -0.95 * Math.sin(Math.PI * 2 * U.smooth(U.seg(t, 0.12, 0.6)));   // wrist roll: one flat, then the other
      const edge = Math.sin(Math.PI * U.smooth(U.seg(t, 0.6, 0.88)));
      P.knifeRoot.rotation.x = 0.45 * edge; rz -= 0.2 * edge; py += 0.012 * edge;
    }
    // The hand follows the grip through every swing and turn of the wrist
    if (P.handRel && P.rightHand) {
      P.knifeRoot.updateMatrix();
      _m.multiplyMatrices(P.knifeRoot.matrix, P.handRel);
      _m.decompose(P.rightHand.position, P.rightHand.quaternion, _v3);
    }
  }
  if (wep.thrown && P.star) {
    // Throw: cock back beside the ear, flick forward (the star leaves), a fresh one comes up
    P.star.visible = true;
    if (pl.starT > 0) {
      const t = 1 - pl.starT / wep.fireRate;
      const back = U.smooth(U.seg(t, 0, 0.3)) * (1 - U.smooth(U.seg(t, 0.3, 0.45)));
      const flick = U.smooth(U.seg(t, 0.3, 0.45)) * (1 - U.smooth(U.seg(t, 0.55, 1)));
      px += 0.012 * back - 0.05 * flick; py += 0.045 * back - 0.03 * flick; pz += 0.02 * back - 0.12 * flick;
      rx -= 0.35 * back - 0.5 * flick; rz -= 0.15 * back;
      P.star.visible = t < 0.38 || t > 0.8;
    }
  }
  // arms follow hands: the elbow moves with its hand (a reload's hand dropping to the magazine takes
  // the forearm down with it; a fixed elbow swung the forearm flat across the bottom of the view,
  // its open end showing)
  if (P.leftHand && P.leftArm) {
    _v1.copy(lb.direction).add(P.leftHand.position);
    _v1.y -= armDrop;
    poseArm(P.leftArm, P.leftHand, _v1);
  }
  if (P.rightHand && P.rightArm) {
    if (rb.direction) _v2.copy(rb.direction);
    else _v2.copy(rb.elbow).sub(rb.pos);
    poseArm(P.rightArm, P.rightHand, _v2.add(P.rightHand.position));
  }

  // Never tip the muzzle down past about 26 degrees: the pose turns about the trigger, so a steeper dip
  // swings the forearms up into the camera. A draw (0.85) or a grenade throw (0.7) on top of the
  // pistol's sprint pose filled the view with a sleeve for a few frames (round 41). The rest of the
  // dip becomes a drop.
  if (rx < -MAX_DIP) { py -= (-MAX_DIP - rx) * 0.3; rx = -MAX_DIP; }

  // springs (recoil & landing)
  const kick = step(springs.kz, dt), rise = step(springs.kr, dt), roll = step(springs.kroll, dt), landY = step(springs.ky, dt);
  // smooth base pose
  if (!VMS.inited) { VMS.pos.set(px, py, pz); VMS.rot.set(rx, ry, rz); VMS.inited = true; }
  const k = Math.min(1, dt * 18);
  VMS.pos.x = U.lerp(VMS.pos.x, px, k); VMS.pos.y = U.lerp(VMS.pos.y, py, k); VMS.pos.z = U.lerp(VMS.pos.z, pz, k);
  VMS.rot.x = U.lerp(VMS.rot.x, rx, k); VMS.rot.y = U.lerp(VMS.rot.y, ry, k); VMS.rot.z = U.lerp(VMS.rot.z, rz, k);
  root.position.set(VMS.pos.x + sw.x, VMS.pos.y + sw.y + landY * 0.03 - pl.landDip * 0.25, VMS.pos.z + sw.z + kick * 0.02);
  root.rotation.set(VMS.rot.x + rise * 0.02, VMS.rot.y, VMS.rot.z + roll * 0.02);
  if (sw.rx || sw.ry || sw.rz) root.quaternion.premultiply(_q.setFromEuler(_e.set(sw.rx, sw.ry, sw.rz)));
}

export const Viewmodel = { init, equip, update, fire, ejectShell, rack, land, muzzleWorld, setVisible, visible };
