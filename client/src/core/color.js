/**
 * Colour management for three r128 (side-effect module).
 *
 * Every hex colour in the code base is written in sRGB. This patch converts
 * hex colours to linear on the way in, so materials, tints and lights render
 * as designed. It must be imported before any THREE.Color is created, which
 * is why src/index.js imports it first.
 */
import * as THREE from 'three';

(() => {
  const setHex = THREE.Color.prototype.setHex;
  THREE.Color.prototype.setHex = function (hex) { setHex.call(this, hex); return this.convertSRGBToLinear(); };
})();
