/**
 * How a lit surface is shaded: what the game adds to three.js r128's own shaders, once, before any is compiled
 * (installLighting, called by app/renderer.js as soon as the renderer exists). It changes the shared shader chunks, so
 * every MeshStandardMaterial gets it, the ones with an onBeforeCompile of their own too. The lighting is for WebGL 2
 * only: on WebGL 1 the game keeps three's.
 *
 * - The tone curve is the game's own (THREE.CustomToneMapping): the darks stay as they are, so what stands in the shade
 *   can be read, and the brightest third bends over softly, so a sunlit wall keeps its colour.
 * - Haze is light the air adds on the way: it is mixed in before the tone curve, by the real distance (three's own goes
 *   by depth, so it changed as you turned round). Its colour is the light of the sky at the horizon. Low mist (mist.js)
 *   goes in just before it.
 * - Relief (Assets.relief): one lookup gives a surface's slopes and how rough it is there. A normalMap in this game is
 *   always one of those.
 * - A light that is off costs nothing (the explosion's and muzzle flash's lights are always in the scene, at 0).
 * - The sun: nothing is worked out for a surface turned away from it or in shadow, and its shadow is looked up in our
 *   own map (sun-shadows.js) with the graphics card comparing and blending: a soft 5 x 5 texel edge on HIGH
 *   (PCFSoftShadowMap), 3 x 3 on MEDIUM (PCFShadowMap), 2 x 2 on LOW (BasicShadowMap).
 * - Thin things (thin(material, share)): cloth and paper pass on a share of the sun that falls on their other side, unless
 *   something stands in its way. Only their own shader has the code for it.
 * - Everything else that reaches a surface comes from the map's soft light (light-volume.js): two lookups in place of
 *   three's sixteen in the sky's picture. Only a smooth surface still mirrors that picture, as far as it can see the sky.
 *   Each scene says before it is drawn where it is seen from (World.lightFrom).
 */
import * as THREE from 'three';
import { AIR_GLSL, air } from './light-volume.js';
import { MIST_GLSL, MIST_PARS, mist } from './mist.js';
import { sunShadowMap, sunShadowSize } from './sun-shadows.js';

/** Replace parts of a shader chunk. A part that isn't there is an error: the shaders must never half change. */
function patch(name, pairs) {
  const tight = (s) => s.replace(/\n\s*\n/g, '\n');   // (three's build leaves the empty lines out, its source doesn't)
  let s = tight(THREE.ShaderChunk[name]);
  for (const [part, to] of pairs) {
    const from = tight(part);
    if (s.split(from).length !== 2) throw new Error(`light-shaders: "${from.slice(0, 60)}" isn't in ${name} once`);
    s = s.replace(from, () => to);
  }
  THREE.ShaderChunk[name] = s;
}

/** Uniforms every lit material shares: `clone` returns the object itself, so three's per-material copies are one. */
const share = (v) => { v.clone = () => v; return { value: v }; };
const shared = { sunShadowMap: share(sunShadowMap), sunShadowSize: share(sunShadowSize) };
Object.entries(air).forEach(([name, v]) => { shared[name] = share(v); });

const SUN_SHADOW = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0

	uniform highp sampler2DShadow sunShadowMap;
	uniform vec2 sunShadowSize;

	/** The share of the sun that reaches a point, 0 to 1, from its place in the sun's map (tent filters after I. Castano). */
	float sunShadow( const in vec3 at ) {

		if ( any( greaterThan( abs( at - 0.5 ), vec3( 0.5 ) ) ) ) return 1.0;

		#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_PCF_SOFT )

			vec2 uv = at.xy * sunShadowSize.x, base = floor( uv + 0.5 ), f = uv + 0.5 - base;
			base -= 0.5;
			#define TAP( tu, tv ) texture( sunShadowMap, vec3( ( base + vec2( tu, tv ) ) * sunShadowSize.y, at.z ) )

			#ifdef SHADOWMAP_TYPE_PCF

				vec2 w0 = 3.0 - 2.0 * f, w1 = 1.0 + 2.0 * f, p0 = ( 2.0 - f ) / w0 - 1.0, p1 = f / w1 + 1.0;
				return ( w0.y * ( w0.x * TAP( p0.x, p0.y ) + w1.x * TAP( p1.x, p0.y ) ) + w1.y * ( w0.x * TAP( p0.x, p1.y ) + w1.x * TAP( p1.x, p1.y ) ) ) / 16.0;

			#else

				vec2 w0 = 4.0 - 3.0 * f, w2 = 1.0 + 3.0 * f, p0 = ( 3.0 - 2.0 * f ) / w0 - 2.0, p1 = ( 3.0 + f ) / 7.0, p2 = f / w2 + 2.0;
				// (all nine, always: stopping when the corners agree drew dark dashes along thin edges)
				return ( w0.y * ( w0.x * TAP( p0.x, p0.y ) + 7.0 * TAP( p1.x, p0.y ) + w2.x * TAP( p2.x, p0.y ) )
					+ 7.0 * ( w0.x * TAP( p0.x, p1.y ) + 7.0 * TAP( p1.x, p1.y ) + w2.x * TAP( p2.x, p1.y ) )
					+ w2.y * ( w0.x * TAP( p0.x, p2.y ) + 7.0 * TAP( p1.x, p2.y ) + w2.x * TAP( p2.x, p2.y ) ) ) / 144.0;

			#endif

		#else

			return texture( sunShadowMap, at );

		#endif

	}

#endif
`;

const AIR = /* glsl */`
${AIR_GLSL}
	uniform vec3 airEye;
	uniform mat3 airTurn;

	/** The light a surface mirrors. A rough one gets its surroundings' from that side, a smooth one the sky's picture too. */
	vec3 airMirror( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {

		vec3 q = airTurn * normalize( mix( reflect( - viewDir, normal ), normal, roughness * roughness ) );
		float soft = 1.0;
		vec3 light = vec3( 0.0 );
		#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )

			soft = smoothstep( 0.5, 0.65, roughness );
			if ( soft < 1.0 ) {

				// (how much of the sky on that side is open, against all of it)
				float open = clamp( airSeen.w * airSide( airSeen.xyz, q ) / ( 0.5 + 0.5 * max( q.y, 0.15 ) ), 0.0, 1.0 ) * smoothstep( - 0.1, 0.1, q.y );
				light = airBack.rgb * max( 1.0 + 2.0 * airBack.w * q.y, 0.0 );
				if ( open > 0.0 ) light += textureCubeUV( envMap, q, roughness ).rgb * envMapIntensity * open;
				light *= 1.0 - soft;

			}

		#endif
		if ( soft > 0.0 ) light += airLight( q ) * soft;
		return light;

	}
`;

const CURVE = /* glsl */`vec3 CustomToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color * ( 1.0975 * color + 0.415 ) / ( color * ( color + 0.5709 ) + 0.4735 ) );
}`;
const HAZE = /* glsl */`
#ifdef USE_FOG
${MIST_GLSL}
	#ifdef FOG_EXP2
		float haze = 1.0 - exp( - fogDensity * fogDensity * dot( fogPlace, fogPlace ) );
	#else
		float haze = smoothstep( fogNear, fogFar, length( fogPlace ) );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, haze );
#endif
`;
function installTone() {
  const { ShaderChunk } = THREE;
  patch('tonemapping_pars_fragment', [[`vec3 CustomToneMapping( vec3 color ) { return color; }`, CURVE]]);
  patch('fog_pars_vertex', [[`varying float fogDepth;`, `varying vec3 fogPlace;`]]);
  patch('fog_vertex', [[`fogDepth = - mvPosition.z;`, `fogPlace = mvPosition.xyz;`]]);
  patch('fog_pars_fragment', [[`varying float fogDepth;`, `varying vec3 fogPlace;${MIST_PARS}`]]);
  const low = Object.fromEntries(Object.entries(mist).map(([name, v]) => [name, share(v)]));
  Object.values(THREE.ShaderLib).forEach(({ uniforms }) => { if (uniforms.fogColor) Object.assign(uniforms, low); });
  ShaderChunk.tonemapping_fragment = HAZE + ShaderChunk.tonemapping_fragment;   // (every shader with haze has this chunk)
  ShaderChunk.fog_fragment = '';
}

/** A surface in relief: normalMap holds its slopes (x, y) and its roughness (z), so one lookup does both. */
function installRelief() {
  const { ShaderChunk } = THREE;
  ShaderChunk.roughnessmap_fragment += `
#if defined( STANDARD ) && defined( TANGENTSPACE_NORMALMAP )
	vec3 relief = texture2D( normalMap, vUv ).xyz * 2.0;
	roughnessFactor = min( roughnessFactor * relief.z, 1.0 );
#endif
`;
  patch('normal_fragment_maps', [[`	vec3 mapN = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0;`, `	#ifdef STANDARD
		vec3 mapN = vec3( relief.xy - 1.004, 1.0 );
	#else
		vec3 mapN = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0;
	#endif`]]);
}

/**
 * Make a standard material one that sunlight comes through (before its first draw): `share` of what falls on its far side
 * shows on this one. For sheets up to about 5 cm thick. A clone() loses it: call this again on the clone.
 */
export function thin(material, share) {
  material.defines.THIN = share.toFixed(2);
  return material;
}

let toned = false, installed = false;
/** Change the shader chunks (once) for this renderer; false when it can't light the game's way (WebGL 1). */
export function installLighting(renderer) {
  if (!toned) { toned = true; installTone(); installRelief(); }
  if (!renderer.capabilities.isWebGL2) return false;
  if (installed) return true;
  installed = true;
  THREE.ShaderChunk.shadowmap_pars_fragment += SUN_SHADOW;
  THREE.ShaderChunk.envmap_physical_pars_fragment += AIR;   // (only the standard material's shader has this chunk)
  patch('lights_fragment_begin', [
    // (the point lights: a muzzle flash and an explosion, both at 0 most of the time)
    [`getPointDirectLightIrradiance( pointLight, geometry, directLight );`,
      `directLight.visible = false;
		if ( pointLight.color.r > 0.0 ) getPointDirectLightIrradiance( pointLight, geometry, directLight );`],
    [`vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif

		RE_Direct(`, `vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif

		if ( directLight.visible ) RE_Direct(`],
    [`getSpotDirectLightIrradiance( spotLight, geometry, directLight );`,
      `directLight.visible = false;
		if ( spotLight.color.r > 0.0 ) getSpotDirectLightIrradiance( spotLight, geometry, directLight );`],
    [`spotLightShadow.shadowRadius, vSpotShadowCoord[ i ] ) : 1.0;
		#endif

		RE_Direct(`, `spotLightShadow.shadowRadius, vSpotShadowCoord[ i ] ) : 1.0;
		#endif

		if ( directLight.visible ) RE_Direct(`],
    [`	DirectionalLight directionalLight;
`, `	DirectionalLight directionalLight;
	float facing, lit;
`],
    [`		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif

		RE_Direct( directLight, geometry, material, reflectedLight );`,
    `		directionalLightShadow = directionalLightShadows[ i ];
		#ifdef THIN
			// (from behind, looked up nearer the sun, 9 cm and more the flatter it strikes, or it would stand in its own shadow)
			if ( facing < 0.0 ) directionalLightShadow.shadowBias *= 3.0 / max( - facing, 0.15 );
		#endif
		if ( lit > 0.0 && receiveShadow ) lit = sunShadow( vec3( vDirectionalShadowCoord[ i ].xy, vDirectionalShadowCoord[ i ].z + directionalLightShadow.shadowBias ) );
		#endif

		if ( lit > 0.0 ) {

			directLight.color *= lit;
			#ifdef THIN
			if ( facing < 0.0 ) reflectedLight.directDiffuse -= THIN * facing * PI * directLight.color * BRDF_Diffuse_Lambert( material.diffuseColor );
			else
			#endif
			RE_Direct( directLight, geometry, material, reflectedLight );

		}`],
    [`getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );`,
      `getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );
		facing = dot( geometry.normal, directLight.direction );
		#ifdef THIN
			lit = 1.0;
		#else
			lit = facing > 0.0 ? 1.0 : 0.0;
		#endif`],
    // (there are no light probes in the game: nine terms of nothing)
    [`	irradiance += getLightProbeIrradiance( lightProbe, geometry );
`, '']
  ]);
  patch('lights_fragment_maps', [
    [`	#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
		iblIrradiance += getLightProbeIndirectIrradiance( geometry, maxMipLevel );
	#endif`, `	#ifdef STANDARD
		readAir( airEye - airTurn * vViewPosition, airTurn * geometryNormal );
		iblIrradiance += PI * airLight( airTurn * geometry.normal );
	#endif`],
    [`#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	radiance += getLightProbeIndirectRadiance( geometry.viewDir, geometry.normal, material.specularRoughness, maxMipLevel );
	#ifdef CLEARCOAT
		clearcoatRadiance += getLightProbeIndirectRadiance( geometry.viewDir, geometry.clearcoatNormal, material.clearcoatRoughness, maxMipLevel );
	#endif
#endif`, `#if defined( STANDARD ) && defined( RE_IndirectSpecular )
	radiance += airMirror( geometry.viewDir, geometry.normal, material.specularRoughness );
#endif`]
  ]);
  ['standard', 'physical'].forEach((id) => Object.assign(THREE.ShaderLib[id].uniforms, shared));
  return true;
}
