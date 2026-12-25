/**
 * Mist that lies low: a layer of air that is thickest at one height and thins out above it (over the river by day, along
 * the deck at night). It is worked out, not drawn: how much of it lies between the eye and a surface has an exact answer,
 * so every surface with haze adds it in its own shader (light-shaders.js), with no texture and nothing to sort. It looks
 * the same on every preset, since it hides things a little: nobody sees further by lowering the graphics.
 *
 * A map's MIST: { day, night }, each { color, thick, base, high, most } or left out for none:
 *   thick  how much a metre of it hides at its thickest; base: the height where that is (metres)
 *   high   how far above the base it is down to a third; most: the most it may ever hide (0..1)
 *
 * API: setMist(layer | null), mistFrom(camera) before the world is drawn, mist (the uniforms), MIST_PARS and MIST_GLSL
 */
import * as THREE from 'three';

/** mistUp: which way is up, as the camera sees it. mistAir: how thick it is at the eye, 1 / high, most. */
export const mist = { mistUp: new THREE.Vector3(0, 1, 0), mistAir: new THREE.Vector3(), mistColor: new THREE.Color() };
let layer = null;

export function setMist(next) {
  layer = next || null;
  if (layer) mist.mistColor.setHex(layer.color); else mist.mistAir.set(0, 0, 0);
}

export function mistFrom(camera) {
  if (!layer) return;
  const m = camera.matrixWorld.elements;
  mist.mistUp.set(m[1], m[5], m[9]);
  mist.mistAir.set(layer.thick * Math.exp((layer.base - m[13]) / layer.high), 1 / layer.high, layer.most);
}

export const MIST_PARS = /* glsl */`
	uniform vec3 mistUp, mistAir, mistColor;
`;
export const MIST_GLSL = /* glsl */`
	if ( mistAir.x > 0.0 ) {
		float rise = dot( mistUp, fogPlace ) * mistAir.y;
		float through = mistAir.x * length( fogPlace ) * ( abs( rise ) < 0.001 ? 1.0 : ( 1.0 - exp( - rise ) ) / rise );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, mistColor, mistAir.z * ( 1.0 - exp( - through ) ) );
	}
`;
