/**
 * The Zephyr's life in first person: its fan, its lights and the spark between its claws (the model puts
 * them in parts.ion, weapons/models/zephyr.js). Only looks: it reads the player's state and changes none.
 *
 *   init(parts)          a gun is drawn: a Zephyr starts dark and still, and winds up
 *   fire()               a shot: the fan races, the tube and the spark flare
 *   update(dt, pl, size) every frame; size: the magazine's
 *
 * The tube is as bright as the cell is full. In a reload it dies as the cell comes out, and the new one
 * lights it again with a surge when it clicks in.
 */
import * as THREE from 'three';
import { U } from '../core/utils.js';

/** Turns a second at rest, and what a shot or a fresh cell adds. */
const IDLE = 0.9, RACE = 5;
/** When the old cell is out of sight and the new one comes up, and when it clicks in (parts of the reload; reload.js moves it). */
const SWAP = 0.365, CLICK = 0.58;
let ion = null, turn = 0, speed = 0, power = 0, flare = 0, clicked = true, clock = 0;
const dark = new THREE.Color(0x0b0f0c);

function init(parts) {
  ion = parts.ion || null;
  speed = power = flare = 0; clicked = true;
}

function fire() { if (ion) { flare = 1; speed = RACE; } }

function update(dt, pl, size) {
  if (!ion) return;
  clock += dt;
  const slot = pl.slots[pl.activeSlot];
  const left = Math.min(1, (slot?.mag ?? size) / (slot?.size || size));
  const p = pl.reloading ? 1 - pl.reloadTimer / pl.reloadDuration : 1;
  const out = p > 0.2 && p < CLICK;          // no cell in the gun
  if (out) clicked = false;
  else if (!clicked) { clicked = true; if (p >= CLICK) { flare = 0.8; speed = RACE; } }   // (not when a reload is broken off)
  const fresh = pl.reloading && p >= SWAP;
  const want = out ? 0 : 0.4 + 0.6 * (fresh ? 1 : left);
  power += (want - power) * (1 - Math.exp(-dt * (out ? 9 : 6)));
  flare *= Math.exp(-dt * 8);
  const cruise = IDLE * (out ? 0 : 1);
  speed += (cruise - speed) * (1 - Math.exp(-dt * 2.2));

  // Never past two fifths of the gap between two blades in a frame, or the fan seems to run backwards
  turn = (turn + Math.min(speed * 2 * Math.PI * dt, 0.4 * 2 * Math.PI / ion.blades)) % (2 * Math.PI);
  ion.fan.rotation.z = turn;
  ion.blur.material.opacity = 0.42 * U.smooth(U.seg(speed, 1.4, 4));
  ion.blur.visible = ion.blur.material.opacity > 0.01;

  const hum = 1 + 0.05 * Math.sin(clock * 7.3) + 0.03 * Math.sin(clock * 17.9);
  const lit = power * hum;
  ion.lit.emissiveIntensity = 0.52 * lit + 0.9 * flare;
  ion.glow.color.copy(dark).lerp(ion.glowColor, Math.min(1, 0.12 + 0.88 * lit)).multiplyScalar(1 + 0.5 * flare);
  ion.cell.color.copy(dark).lerp(ion.glowColor, 0.1 + 0.9 * (fresh ? 1 : left));
  // the spark jumps about between the claws, and is gone with the cell
  const jump = 0.86 + 0.14 * Math.sin(clock * 31) * Math.sin(clock * 12.7);
  ion.spark.scale.setScalar(Math.max(0.001, Math.min(1, power * 1.6) * jump + 0.7 * flare));
}

export const Ion = { init, fire, update };
