/**
 * Soft light: for every point of a map's air, how much of the sky it sees and from where, and the light that the
 * surfaces round it throw back (the sun on a floor lighting the ceiling, a dark corner behind a crate). Everything in
 * the map is lit by it, people and guns too (light-shaders.js reads it), in place of the same light everywhere.
 *
 * It is worked out on the graphics card right after a map is built, a few directions a frame, so there is no file to
 * bake, to download or to go stale. For each direction the map's still geometry is drawn from far off, layer behind
 * layer (depth peeling): between two layers there is air, and its points see the layer above and the layer below.
 * Three rounds, each lighting the surfaces with the result of the one before, so light bounces three times. The map's
 * lamps come first, one by one, each with the shadows of what stands round it.
 *
 *   lightJob(group, map, light, lamps)   a map's volume, empty at first. light: { name ('day' or 'night'), sun, sky,
 *                                  ground (linear colours), lamps (how much of their light: 1 all) }; lamps: flush()'s
 *                                  list (batching.js)
 *   stepLight(renderer, job, n, points)   work on it: n directions more (Infinity: all that is left); true once it is
 *                                  done. points: how many the volume may have (only the first call's count)
 *   lightDone(renderer, job)       whether it is (a lost context takes it away again)
 *   AIR_GLSL, air                  the shader's side: the functions that read a volume, and their uniforms' values
 *   setOpenAir(sky, ground)        the light where nothing is in the way
 *   readVolume(renderer, job, tint, fade)   make a job's volume the one that is read (null: open air everywhere), its
 *                                  thrown back light times `tint`
 *   fadeVolume(renderer, dt)       per frame: a volume that came late fades in
 *   lightFrom(camera, near, open)  before a scene is drawn: which camera it is seen from (light-shaders.js needs it)
 *
 * What stands in the way: every still mesh of the map's group with a solid lit material. `userData.noLight` leaves a
 * mesh and what is in it out (something that moves). A material's emissive light counts `userData.glow` times (1; 0 is
 * a glow that lights nothing); one that is dimmed at night says how bright it is in `userData.shine` ({ day, night }).
 * `userData.lamp` marks a lamp's glass: its light is the lamp's own, and passes through it.
 *
 * What is stored, in two RGBA8 3D textures (x, z, height): the light thrown back and how much sky is seen (their square
 * roots: the steps between dark ones are small); the side the sky is seen on, and whether the light thrown back comes
 * from below or above.
 */
import * as THREE from 'three';
import { SUN_DIR } from './state.js';

/** Directions looked in, round by round, and the drawings' size in pixels: for a big volume, and for a weak card's. */
const FULL = { rounds: [24, 40, 96], size: 768 }, LESS = { rounds: [16, 24, 48], size: 512 }, FEW = 1e6;
/** A map with fewer triangles than this has up to three times as many in the last round (each costs less, and a room's few windows need them). */
const LIGHT_MAP = 2e5;
/** Layers peeled. */
const LAYERS = 6;
/** The finest distance between a volume's points in metres (the preset says how many there may be; each takes 8 bytes). */
const FINEST = 0.25;
/** A surface's light is read this many points off it, clear of the ones inside or behind it. */
const OFF = 1.5;
/** The brightest light thrown back that can be stored, and the brightest glow. */
const RANGE = 2, GLOW = 16;
/** How much of its colour a surface keeps to itself: light thrown back three times would dye a whole room, which eyes and cameras make up for. */
const GREY = 0.6;
/** A lamp's light ends where it is this weak, or this far off in metres. */
const FAINT = 0.02, REACH = 16;

// ---- The shader's side ----
const carrier = () => new THREE.Texture();   // (three.js only binds it: the 3D textures are made here, on the GL context)
/** Values of the uniforms in AIR_GLSL. airUse: x how much of the volume counts (0: open air), y OFF in metres. */
export const air = {
  airA: carrier(), airB: carrier(),
  airFrom: new THREE.Vector3(), airSize: new THREE.Vector3(1, 1, 1), airUse: new THREE.Vector2(0, 0.5),
  airSky: new THREE.Vector3(), airGround: new THREE.Vector3(), airTint: new THREE.Vector3(1, 1, 1),
  airEye: new THREE.Vector3(), airTurn: new THREE.Matrix3()
};
/**
 * readAir(place, normal) looks a surface's light up; airLight(n) is what reaches it from the side n faces (1 = a white
 * surface looks 1). airSide(to, n): what light that comes in round `to` (0 long: from everywhere, 0.5: from one half of all
 * directions, 1: from one of them) gives a surface facing n, against its average over all sides.
 */
export const AIR_GLSL = /* glsl */`
	uniform highp sampler3D airA, airB;
	uniform vec3 airFrom, airSize, airSky, airGround, airTint;
	uniform vec2 airUse;
	vec4 airSeen, airBack;   // (the sky: on which side, how much of it; the rest: its light, from above or below)

	void readAir( const in vec3 place, const in vec3 normal ) {

		airSeen = vec4( 0.0, 0.5, 0.0, 0.5 );
		airBack = vec4( airGround * 0.5, - 0.5 );
		vec3 at = ( place + normal * airUse.y - airFrom ) * airSize;
		vec2 side = min( at.xz, 1.0 - at.xz ) / airSize.xz;
		float k = airUse.x * clamp( 0.5 * min( min( side.x, side.y ), min( ( 1.0 - at.y ) / airSize.y, at.y / airSize.y + 2.0 ) ), 0.0, 1.0 );
		if ( k > 0.0 ) {

			vec4 a = texture( airA, at.xzy ), b = texture( airB, at.xzy );
			airSeen = mix( airSeen, vec4( b.xyz * 2.0 - 1.0, a.w * a.w * 0.5 ), k );
			airBack = mix( airBack, vec4( a.rgb * a.rgb * ${RANGE.toFixed(1)} * airTint, b.w * 2.0 - 1.0 ), k );

		}

	}
	float airSide( const in vec3 to, const in vec3 n ) {

		float r = length( to ), d = dot( to, n );
		return r > 0.5 ? 4.0 * r * pow( max( 0.5 + 0.5 * d / r, 0.0 ), 4.0 * r - 1.0 ) : 1.0 + 2.0 * d;

	}
	vec3 airLight( const in vec3 n ) {

		return airSky * ( airSeen.w * airSide( airSeen.xyz, n ) ) + airBack.rgb * max( 1.0 + 2.0 * airBack.w * n.y, 0.0 );

	}
`;

const now = { sky: new THREE.Vector3(), ground: new THREE.Vector3(), share: 0, full: 0, off: 0.5 };
/** The light in the open: from the sky on a white surface facing up, from the ground round the map on one facing down. */
export function setOpenAir(sky, ground) { now.sky.fromArray(sky); now.ground.fromArray(ground); }

/**
 * Before a scene is drawn: the camera it is seen from in the world (the first-person gun's own camera stays at the
 * origin). near: how far off its surfaces it reads the air, 1 as in the world. open: { sky, ground } for a scene that is
 * nowhere on the map (a picture of a plate).
 */
export function lightFrom(camera, near = 1, open = null) {
  air.airEye.setFromMatrixPosition(camera.matrixWorld);
  air.airTurn.setFromMatrix4(camera.matrixWorld);
  air.airUse.set(open ? 0 : now.share, now.off * near);
  if (open) { air.airSky.fromArray(open.sky); air.airGround.fromArray(open.ground); } else { air.airSky.copy(now.sky); air.airGround.copy(now.ground); }
}

let nothing = null;
/** Make a job's volume the one the shaders read (tint: times its thrown back light; fade: over half a second); null, or one that isn't ready: open air everywhere. */
export function readVolume(renderer, job, tint = [1, 1, 1], fade = false) {
  const gl = renderer.getContext();
  if (!nothing || nothing.epoch !== renderer.properties) {
    // (a sampler always needs a texture: one point of nothing)
    const t = gl.createTexture();
    renderer.state.activeTexture();
    renderer.state.bindTexture(gl.TEXTURE_3D, t);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, 1, 1, 1);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    nothing = { t, epoch: renderer.properties };
  }
  const ready = !!job && lightDone(renderer, job) && !job.failed;
  [[air.airA, job?.a], [air.airB, job?.b]].forEach(([carry, tex]) => {
    const p = renderer.properties.get(carry);
    p.__webglInit = true; p.__webglTexture = ready ? tex : nothing.t;
  });
  now.full = ready ? 1 : 0;
  now.share = fade ? 0 : now.full;
  air.airTint.fromArray(tint);
  if (ready) { air.airFrom.copy(job.from); air.airSize.set(1 / job.span.x, 1 / job.span.y, 1 / job.span.z); now.off = job.off; }
}
export function fadeVolume(renderer, dt) {
  if (nothing && nothing.epoch !== renderer.properties) readVolume(renderer, null);   // (a lost context took it)
  if (now.share < now.full) now.share = Math.min(now.full, now.share + dt * 2);
}

// ---- What the light falls on ----
const averages = new WeakMap(), root = (v, max = 1) => 255 * Math.sqrt(v / max);
/** A texture's average colour (linear). */
function average(tex) {
  if (!tex?.image) return [1, 1, 1];
  if (averages.has(tex)) return averages.get(tex);
  let out = [1, 1, 1];
  try {
    const c = document.createElement('canvas'), n = 16;
    c.width = c.height = n;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(tex.image, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data, srgb = tex.encoding === THREE.sRGBEncoding, col = new THREE.Color(), sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) {
      col.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
      if (srgb) col.convertSRGBToLinear();
      sum[0] += col.r; sum[1] += col.g; sum[2] += col.b;
    }
    out = sum.map((v) => v / (n * n));
  } catch { /* (not an image: taken as white) */ }
  averages.set(tex, out);
  return out;
}
/** What light passes: glass, nets, painted marks lying on a surface, and what isn't lit at all (skies, pictures of far cities). */
const passes = (m) => !m.isMeshStandardMaterial || m.transparent || m.alphaTest > 0 || m.polygonOffset;

const IDENTITY = new THREE.Matrix4();
/** The map's still geometry near its volume as one list of vertices: place, normal (w: both faces show), colour, glow. The first `solid` indices leave the lamps' glasses out. In slices. */
function* collect(group, box, mood) {
  const near = box.clone().expandByVector(new THREE.Vector3(40, 45, 40)), meshes = [], bounds = new THREE.Box3();
  group.updateWorldMatrix(true, true);
  const visit = (o) => {
    if (o.userData.noLight) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !passes(o.material)) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (bounds.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(near)) meshes.push(o);
    }
    o.children.forEach(visit);
  };
  visit(group);
  meshes.sort((a, b) => !!a.material.userData.lamp - !!b.material.userData.lamp);
  let nv = 0, ni = 0, solid = 0;
  meshes.forEach(({ geometry: g }) => { const n = g.attributes.position.count; nv += n; ni += g.index ? g.index.count : n; });
  const place = new Float32Array(nv * 3), normal = new Int8Array(nv * 4), tint = new Uint8ClampedArray(nv * 4), glow = new Uint8ClampedArray(nv * 4), index = new Uint32Array(ni);
  let v = 0, i = 0, slice = 0;
  for (const { geometry, material: m, matrixWorld } of meshes) {
    const g = matrixWorld.equals(IDENTITY) ? geometry : geometry.clone().applyMatrix4(matrixWorld), n = g.attributes.position.count, ix = g.index?.array;
    const N = g.attributes.normal.array, C = m.vertexColors ? g.attributes.color?.array : null;
    // (a shape seen from inside faces the other way and is wound the other way round)
    const both = m.side === THREE.DoubleSide ? 127 : 0, inside = m.side === THREE.BackSide, f = inside ? -127 : 127;
    const a = average(m.map), e = average(m.emissiveMap), k = m.userData.lamp ? 0 : (m.userData.shine?.[mood] ?? m.emissiveIntensity) * (m.userData.glow ?? 1);
    const [r, gr, bl] = [m.color.r * a[0], m.color.g * a[1], m.color.b * a[2]], shine = [m.emissive.r * e[0] * k, m.emissive.g * e[1] * k, m.emissive.b * e[2] * k].map((x) => root(x, GLOW));
    place.set(g.attributes.position.array, v * 3);
    for (let j = 0, q = v * 4; j < n * 3; j += 3, q += 4) {
      normal[q] = N[j] * f; normal[q + 1] = N[j + 1] * f; normal[q + 2] = N[j + 2] * f; normal[q + 3] = both;
      const cr = C ? r * C[j] : r, cg = C ? gr * C[j + 1] : gr, cb = C ? bl * C[j + 2] : bl, grey = (0.2126 * cr + 0.7152 * cg + 0.0722 * cb) * GREY;
      tint[q] = root(cr * (1 - GREY) + grey); tint[q + 1] = root(cg * (1 - GREY) + grey); tint[q + 2] = root(cb * (1 - GREY) + grey);
      glow[q] = shine[0]; glow[q + 1] = shine[1]; glow[q + 2] = shine[2];
    }
    const count = ix ? ix.length : n, second = inside ? 2 : 1, third = inside ? 1 : 2;
    for (let j = 0; j < count; j += 3, i += 3) {
      index[i] = v + (ix ? ix[j] : j); index[i + 1] = v + (ix ? ix[j + second] : j + second); index[i + 2] = v + (ix ? ix[j + third] : j + third);
    }
    v += n; slice += n;
    if (!m.userData.lamp) solid = i;
    if (slice > 2e5) { slice = 0; yield; }
  }
  return { place, normal, tint, glow, index, solid };
}

/** The solid triangles sorted into cells over the box and a lamp's reach round it. Returns (at, reach) => the indices of those near a spot. In slices. */
function* sorted({ place, index, solid }, box) {
  const CELL = 4, lo = box.min.toArray().map((v) => v - REACH), n = box.max.toArray().map((v, k) => Math.ceil((v + REACH - lo[k]) / CELL));
  const start = new Uint32Array(n[0] * n[1] * n[2] + 1), a = [0, 0, 0], b = [0, 0, 0];
  const cells = (f) => { for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) for (let x = a[0]; x <= b[0]; x++) f((y * n[2] + z) * n[0] + x); };
  const between = (k, min, max) => { a[k] = Math.max(0, Math.floor((min - lo[k]) / CELL)); b[k] = Math.min(n[k] - 1, Math.floor((max - lo[k]) / CELL)); };
  const walk = function* (f) {
    for (let t = 0; t < solid; t += 3) {
      for (let k = 0; k < 3; k++) {
        const p = place[index[t] * 3 + k], q = place[index[t + 1] * 3 + k], r = place[index[t + 2] * 3 + k];
        between(k, Math.min(p, q, r), Math.max(p, q, r));
      }
      cells((c) => f(c, t));
      if (t % 6e5 === 0) yield;
    }
  };
  yield* walk((c) => { start[c + 1]++; });
  for (let c = 1; c < start.length; c++) start[c] += start[c - 1];
  const list = new Uint32Array(start[start.length - 1]), fill = start.slice(), seen = new Uint32Array(solid / 3), out = new Uint32Array(solid);
  yield* walk((c, t) => { list[fill[c]++] = t; });
  let stamp = 0;
  return (at, reach) => {
    let m = 0;
    stamp++;
    at.forEach((v, k) => between(k, v - reach, v + reach));
    cells((c) => {
      for (let i = start[c]; i < start[c + 1]; i++) {
        const t = list[i];
        if (seen[t / 3] === stamp) continue;
        seen[t / 3] = stamp;
        out[m++] = index[t]; out[m++] = index[t + 1]; out[m++] = index[t + 2];
      }
    });
    return out.subarray(0, m);
  };
}

// ---- Programs ----
const DRAW_VS = /* glsl */`#version 300 es
	layout( location = 0 ) in vec3 place; layout( location = 1 ) in vec4 normal; layout( location = 2 ) in vec4 tint; layout( location = 3 ) in vec4 glow;
	uniform mat4 view;
	out vec3 vPlace, vNormal, vTint, vGlow;
	flat out float vBoth;
	void main() {
		vPlace = place; vNormal = normal.xyz; vBoth = normal.w; vTint = tint.rgb * tint.rgb; vGlow = glow.rgb * glow.rgb * ${GLOW.toFixed(1)};
		gl_Position = view * vec4( place, 1.0 );
	}`;
/** A layer: the light its surfaces send out, and which side of them is up (alpha: 1/3 the underside, 2/3 the top, 1 both). */
const DRAW_FS = /* glsl */`#version 300 es
	precision highp float;
	precision highp sampler3D;
	in vec3 vPlace, vNormal, vTint, vGlow;
	flat in float vBoth;
	uniform highp sampler2D before;
	uniform bool first;
	uniform highp sampler2DShadow sunMap;
	uniform mat4 sunView;
	uniform vec3 sunDir, sunLight;
	out vec4 seen;
	${AIR_GLSL}
	vec3 reaches( vec3 n ) {
		float s = dot( n, sunDir );
		if ( s > 0.0 ) s *= texture( sunMap, ( sunView * vec4( vPlace + n * 0.08, 1.0 ) ).xyz * 0.5 + 0.5 );
		readAir( vPlace, n );
		return sunLight * max( s, 0.0 ) + airLight( n );
	}
	void main() {
		if ( ! first && gl_FragCoord.z <= texelFetch( before, ivec2( gl_FragCoord.xy ), 0 ).r + 2e-7 ) discard;
		vec3 n = normalize( vNormal ), l = vGlow + vTint * ( vBoth > 0.5 ? 0.5 * ( reaches( n ) + reaches( - n ) ) : reaches( n ) );
		seen = vec4( l, vBoth > 0.5 ? 1.0 : gl_FrontFacing ? 0.667 : 0.333 );
	}`;
const DEPTH_FS = `#version 300 es
	precision highp float;
	void main() {}`;
const FULL_VS = `#version 300 es
	void main() { gl_Position = vec4( vec2( gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1 ), 0.0, 1.0 ); }`;

/** The points of a volume laid out flat, one tile per height. */
const FLAT = /* glsl */`#version 300 es
	precision highp float;
	precision highp int;
	uniform ivec4 grid;   // points along x, z and up; tiles in a row
	ivec3 pointAt( ivec2 px ) { ivec2 t = px / grid.xy; return ivec3( px - t * grid.xy, t.y * grid.w + t.x ); }
	ivec2 flat2( ivec3 v ) { return v.xy + ivec2( v.z % grid.w, v.z / grid.w ) * grid.xy; }
	bool inside( ivec3 v ) { return all( greaterThanEqual( v, ivec3( 0 ) ) ) && all( lessThan( v, grid.xyz ) ); }
	const vec3 LUM = vec3( 0.2126, 0.7152, 0.0722 );
	/** The six points next to one. */
	ivec3 beside( int i ) { return i == 0 ? ivec3( 1, 0, 0 ) : i == 1 ? ivec3( - 1, 0, 0 ) : i == 2 ? ivec3( 0, 1, 0 ) : i == 3 ? ivec3( 0, - 1, 0 ) : i == 4 ? ivec3( 0, 0, 1 ) : ivec3( 0, 0, - 1 ); }
`;
/** The nearest a lamp's six pictures show. */
const CLOSE = 0.05;
/**
 * What one lamp gives each point near it, `soft` metres wide, less its shadows (a picture of what is round it on each
 * side). to: the way a flat one faces. (In a room, walls face the lamp: a surface on its side gets 0.4 of what one that
 * looks straight at it does, one under it 0.9.)
 */
const LAMP_FS = `${FLAT}
	uniform vec3 from, pitch, lamp, to, light;
	uniform float soft, reach;
	uniform highp samplerCubeShadow walls;
	out vec4 back;
	void main() {
		vec3 d = from + ( vec3( pointAt( ivec2( gl_FragCoord.xy ) ).xzy ) + 0.5 ) * pitch - lamp, a = abs( d );
		float l = length( d ), end = l / reach, z = max( a.x, max( a.y, a.z ) );
		vec3 w = d / max( l, 1e-4 );
		float e = max( 1.0 - end * end * end * end, 0.0 );
		e *= e / ( l * l + soft * soft ) * ( to == vec3( 0.0 ) ? 1.0 : max( dot( w, to ), 0.0 ) );
		if ( e <= 0.0 ) discard;
		e *= texture( walls, vec4( w, ( reach + ${CLOSE} - 2.0 * reach * ${CLOSE} / max( z, ${CLOSE} ) ) / ( reach - ${CLOSE} ) * 0.5 + 0.4999 ) );
		back = vec4( light, - 0.6 * w.y * dot( light, LUM ) ) * e * 0.4;
	}`;
const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
/**
 * One direction's share: what each point sees up along it and down along it. back: light, times how high it comes from;
 * sky: the directions it is seen in, how many; walls: which side something near is on, how many look into things.
 * share: of the light (this round's), and of the rest (every round's, so it gets better all the way).
 */
const GATHER_FS = `${FLAT}
	uniform highp sampler2D ${each(LAYERS, (i) => `z${i}, c${i}${i < LAYERS - 1 ? ', ' : ''}`)};
	uniform vec3 from, pitch, dir, under;
	uniform mat4 view;
	uniform float deep, near, size;
	uniform vec2 share;
	layout( location = 0 ) out vec4 back; layout( location = 1 ) out vec4 sky; layout( location = 2 ) out vec4 walls;
	void main() {
		ivec3 v = pointAt( ivec2( gl_FragCoord.xy ) );
		if ( v.z >= grid.z ) discard;
		vec3 c = ( view * vec4( from + ( vec3( v.xzy ) + 0.5 ) * pitch, 1.0 ) ).xyz * 0.5 + 0.5;
		ivec2 ij = ivec2( c.xy * size );
		float za = - 9.0, zb = 9.0, z;
		vec4 a = vec4( 0.0 ), b = vec4( 0.0 );
		${each(LAYERS, (i) => `z = texelFetch( z${i}, ij, 0 ).r;
		if ( c.z < z ) { zb = z; b = texelFetch( c${i}, ij, 0 ); } else { za = z; a = texelFetch( c${i}, ij, 0 );
		`)}zb = 0.0; ${'}'.repeat(LAYERS)}
		back = sky = walls = vec4( 0.0 );
		if ( a.a == 0.0 ) sky = vec4( dir, 1.0 );
		else if ( a.a < 0.5 || a.a > 0.9 ) back += vec4( a.rgb, dot( a.rgb, LUM ) * dir.y );
		else walls.a += 1.0;
		if ( b.a > 0.5 || b.a == 0.0 ) { vec3 l = b.a > 0.0 ? b.rgb : zb > 0.0 ? under : vec3( 0.0 ); back += vec4( l, - dot( l, LUM ) * dir.y ); }
		else walls.a += 1.0;
		float da = ( c.z - za ) * deep, db = ( zb - c.z ) * deep;
		if ( da < near ) walls.xyz += dir * ( 1.0 - da / near );
		if ( db > 0.0 && db < near ) walls.xyz -= dir * ( 1.0 - db / near );
		back *= share.x; sky *= share.y; walls *= share.y;
	}`;
/** Each direction leaves its own edge of light on a ceiling: every point is mixed with the ones next to it, but never through a wall. part: what the sums of the rounds so far are to be multiplied by. */
const SMOOTH_FS = `${FLAT}
	uniform highp sampler2D back, sky, walls;
	uniform float part, wallsPart;
	layout( location = 0 ) out vec4 outBack; layout( location = 1 ) out vec4 outSky;
	void main() {
		ivec2 px = ivec2( gl_FragCoord.xy );
		ivec3 v = pointAt( px );
		if ( v.z >= grid.z ) discard;
		outBack = texelFetch( back, px, 0 ); outSky = texelFetch( sky, px, 0 );
		vec4 w = texelFetch( walls, px, 0 ) * wallsPart;
		float n = 1.0;
		if ( w.a <= 0.3 ) for ( int i = 0; i < 6; i ++ ) {
			ivec3 o = v + beside( i );
			if ( ! inside( o ) ) continue;
			vec4 u = texelFetch( walls, flat2( o ), 0 ) * wallsPart;
			vec3 to = vec3( beside( i ).xzy );
			if ( u.a > 0.3 || dot( w.xyz, to ) > 0.015 || dot( u.xyz, to ) < - 0.015 ) continue;
			outBack += 0.5 * texelFetch( back, flat2( o ), 0 ); outSky += 0.5 * texelFetch( sky, flat2( o ), 0 );
			n += 0.5;
		}
		outBack /= n; outSky *= part / n;
	}`;
/**
 * Points a wall's breadth from darker ones take after them (light must not leak through), and points inside things are
 * marked (the sky's alpha -1). Not after a point that looks into things in more than a tenth of its directions, though:
 * it is no room behind a wall but a dark hollow in something thin (an engine's duct, where a wing meets its pylon), and
 * would show outside as a smudge. (Clear air: up to about 0.07.)
 */
const CLEAN_FS = `${FLAT}
	uniform highp sampler2D back, sky, walls;
	uniform vec3 skyLight;
	uniform float wallsPart;
	layout( location = 0 ) out vec4 outBack; layout( location = 1 ) out vec4 outSky;
	float bright( vec4 b, vec4 s ) { return dot( b.rgb + skyLight * s.a, LUM ); }
	void main() {
		ivec2 px = ivec2( gl_FragCoord.xy );
		ivec3 v = pointAt( px );
		if ( v.z >= grid.z ) discard;
		outBack = texelFetch( back, px, 0 ); outSky = texelFetch( sky, px, 0 );
		vec4 w = texelFetch( walls, px, 0 ) * wallsPart;
		if ( w.a > 0.3 ) { outSky.a = - 1.0; return; }
		float l = length( w.xyz );
		if ( l < 0.01 ) return;
		ivec3 o = v + ivec3( round( w.xzy / l * 1.4 ) );
		if ( ! inside( o ) || texelFetch( walls, flat2( o ), 0 ).a * wallsPart > 0.1 ) return;
		vec4 b = texelFetch( back, flat2( o ), 0 ), s = texelFetch( sky, flat2( o ), 0 );
		if ( bright( b, s ) < bright( outBack, outSky ) ) { outBack = b; outSky = s; }
	}`;
/** Points inside things take after the darkest point next to them. */
const GROW_FS = `${FLAT}
	uniform highp sampler2D back, sky;
	uniform vec3 skyLight;
	layout( location = 0 ) out vec4 outBack; layout( location = 1 ) out vec4 outSky;
	float bright( vec4 b, vec4 s ) { return dot( b.rgb + skyLight * s.a, LUM ); }
	void main() {
		ivec2 px = ivec2( gl_FragCoord.xy );
		ivec3 v = pointAt( px );
		if ( v.z >= grid.z ) discard;
		outBack = texelFetch( back, px, 0 ); outSky = texelFetch( sky, px, 0 );
		if ( outSky.a >= 0.0 ) return;
		float best = 1e9;
		for ( int i = 0; i < 6; i ++ ) {
			ivec3 o = v + beside( i );
			if ( ! inside( o ) ) continue;
			vec4 b = texelFetch( back, flat2( o ), 0 ), s = texelFetch( sky, flat2( o ), 0 );
			if ( s.a >= 0.0 && bright( b, s ) < best ) { best = bright( b, s ); outBack = b; outSky = s; }
		}
	}`;
/** One height of the finished volume, packed (see the header). */
const PACK_FS = `${FLAT}
	uniform highp sampler2D back, sky;
	uniform int height;
	layout( location = 0 ) out vec4 a; layout( location = 1 ) out vec4 b;
	void main() {
		ivec2 px = flat2( ivec3( ivec2( gl_FragCoord.xy ), height ) );
		vec4 l = texelFetch( back, px, 0 ), s = texelFetch( sky, px, 0 );
		l.rgb = max( l.rgb, 0.0 ); s.a = max( s.a, 0.0 );
		a = sqrt( vec4( l.rgb / ${RANGE.toFixed(1)}, s.a * 2.0 ) );
		b = 0.5 + 0.5 * clamp( vec4( s.xyz / max( s.a, 1e-4 ), l.a / max( dot( l.rgb, LUM ), 1e-5 ) ), - 1.0, 1.0 );
	}`;

let kit = null;
/** The programs, compiled once per context; null when the card can't draw into the textures this needs. */
function programs(renderer, gl) {
  if (kit && kit.epoch === renderer.properties) return kit.ok ? kit : null;
  kit = { epoch: renderer.properties, ok: false };
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const make = (vs, fs) => {
    const p = gl.createProgram(), shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`light-volume: ${shaders.map((s) => gl.getShaderInfoLog(s)).join(' ')} ${gl.getProgramInfoLog(p)}`);
    shaders.forEach((s) => gl.deleteShader(s));
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const { name } = gl.getActiveUniform(p, i); at[name] = gl.getUniformLocation(p, name); }
    return { p, at };
  };
  try {
    Object.assign(kit, { draw: make(DRAW_VS, DRAW_FS), depth: make(DRAW_VS, DEPTH_FS), lamp: make(FULL_VS, LAMP_FS), gather: make(FULL_VS, GATHER_FS), smooth: make(FULL_VS, SMOOTH_FS), clean: make(FULL_VS, CLEAN_FS), grow: make(FULL_VS, GROW_FS), pack: make(FULL_VS, PACK_FS), ok: true });
  } catch (e) { console.error(e); return null; }   // (a card that can't: the game goes on without)
  return kit;
}

// ---- The work ----
/** A map's volume, still empty: its AIR, or what its cameras see (VIEW) up to 12 m. */
export function lightJob(group, map, light, lamps = []) {
  const [x0, x1, y0, y1, z0, z1] = map.AIR || [...map.VIEW.slice(0, 3), Math.min(map.VIEW[3], 12), ...map.VIEW.slice(4)];
  const box = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  return { group, box, light, lamps, done: false, failed: false, epoch: null, work: null, trash: null, a: null, b: null, from: box.min, span: box.getSize(new THREE.Vector3()), off: 0.5 };
}

/** The sky's directions, spread evenly over the upper half (a golden-angle spiral, turned a little for each round). */
function direction(i, n, round) {
  const y = (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963 + round * 1.7;
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
}
const corner = new THREE.Vector3();
/** The view from far off along `d` that just takes the box in (a matrix), and how many metres deep it is. `above`: what stands over the box still counts. */
function viewFrom(d, box, above = 40) {
  const right = new THREE.Vector3().crossVectors(Math.abs(d.y) > 0.99 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0), d).normalize(), up = new THREE.Vector3().crossVectors(d, right);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y - 1, i & 4 ? box.max.z : box.min.z);
    [right, up, d].forEach((ax, k) => { const s = corner.dot(ax); lo[k] = Math.min(lo[k], s); hi[k] = Math.max(hi[k], s); });
  }
  hi[2] += above; lo[2] -= 1;
  const row = (ax, a, b) => [(2 * ax.x) / (b - a), (2 * ax.y) / (b - a), (2 * ax.z) / (b - a), -(a + b) / (b - a)];
  const m = new THREE.Matrix4().set(...row(right, lo[0], hi[0]), ...row(up, lo[1], hi[1]), ...row(d, lo[2], hi[2]).map((v) => -v), 0, 0, 0, 1);
  return { m: m.elements, deep: hi[2] - lo[2] };
}

/** The six sides of a cube map: the way each looks, and its up. */
const SIDES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]].map((s) => s.map((v) => new THREE.Vector3(...v)));
/** The view from a spot out of one side of the cube round it. */
function viewOut(at, [f, u], far, near = CLOSE) {
  const r = corner.crossVectors(f, u), a = (far + near) / (far - near), b = (2 * far * near) / (far - near);
  return new THREE.Matrix4().set(r.x, r.y, r.z, -r.dot(at), u.x, u.y, u.z, -u.dot(at), f.x * a, f.y * a, f.z * a, -f.dot(at) * a - b, f.x, f.y, f.z, -f.dot(at)).elements;
}

function* bake(gl, k, job, points) {
  const geometry = yield* collect(job.group, job.box, job.light.name), trash = [], { rounds, size: SIZE } = points < FEW ? LESS : FULL;
  const more = Math.min(3, Math.max(1, (LIGHT_MAP * 3) / geometry.index.length)), ROUNDS = [...rounds.slice(0, -1), Math.round(rounds[rounds.length - 1] * more)], ALL = ROUNDS.reduce((a, b) => a + b);
  yield;
  // The grid: as fine as the points allow
  const { span, from } = job, cell = Math.max(FINEST, Math.cbrt((span.x * span.y * span.z) / points));
  const nx = Math.ceil(span.x / cell), nz = Math.ceil(span.z / cell), ny = Math.ceil(span.y / cell), row = Math.ceil(Math.sqrt((ny * nz) / nx)), W = nx * row, H = nz * Math.ceil(ny / row);
  const pitch = [span.x / nx, span.y / ny, span.z / nz];
  job.off = OFF * cell;
  const texture = (target, format, w, h, d, filter) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(target, t);
    if (d) gl.texStorage3D(target, 1, format, w, h, d); else gl.texStorage2D(target, 1, format, w, h);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((f) => gl.texParameteri(target, f, filter));
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R].forEach((f) => gl.texParameteri(target, f, gl.CLAMP_TO_EDGE));
    return t;
  };
  const flat = (format, w, h) => { const t = texture(gl.TEXTURE_2D, format, w, h, 0, gl.NEAREST); trash.push(() => gl.deleteTexture(t)); return t; };
  const target = (colors, depth, side = gl.TEXTURE_2D) => {
    const f = gl.createFramebuffer();
    trash.push(() => gl.deleteFramebuffer(f));
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    colors.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c, 0));
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, side, depth, 0);
    gl.drawBuffers(colors.length ? colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
    return f;
  };
  job.a = texture(gl.TEXTURE_3D, gl.RGBA8, nx, nz, ny, gl.LINEAR);
  job.b = texture(gl.TEXTURE_3D, gl.RGBA8, nx, nz, ny, gl.LINEAR);
  const layers = Array.from({ length: LAYERS }, () => { const z = flat(gl.DEPTH_COMPONENT24, SIZE, SIZE), c = flat(gl.RGBA16F, SIZE, SIZE); return { z, c, f: target([c], z) }; });
  /** Have a depth texture (bound just now) answer whether something is nearer. */
  const compare = (kind) => [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([n, v]) => gl.texParameteri(kind, n, v));
  const SUN = 2048, sunMap = flat(gl.DEPTH_COMPONENT24, SUN, SUN);
  compare(gl.TEXTURE_2D);
  const sums = [0, 1, 2].map(() => flat(gl.RGBA16F, W, H)), sumTarget = target(sums, null);
  const pair = () => { const t = [flat(gl.RGBA16F, W, H), flat(gl.RGBA16F, W, H)]; return { t, f: target(t, null) }; };
  const pairs = [pair(), pair()], lamplight = flat(gl.RGBA16F, W, H), lit = target([lamplight], null);
  const slices = gl.createFramebuffer();
  trash.push(() => gl.deleteFramebuffer(slices));

  // The geometry, once
  const vao = gl.createVertexArray(), buffers = [];
  gl.bindVertexArray(vao);
  [[geometry.place, 3, gl.FLOAT, false], [geometry.normal, 4, gl.BYTE, true], [geometry.tint, 4, gl.UNSIGNED_BYTE, true], [geometry.glow, 4, gl.UNSIGNED_BYTE, true]].forEach(([data, n, type, norm], i) => {
    const b = gl.createBuffer(); buffers.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, 0, 0);
  });
  const ib = gl.createBuffer(); buffers.push(ib);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry.index, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const empty = gl.createVertexArray(), count = geometry.index.length;
  trash.push(() => { gl.deleteVertexArray(vao); gl.deleteVertexArray(empty); buffers.forEach((b) => gl.deleteBuffer(b)); });
  job.trash = trash;
  yield;

  const bind = (unit, kind, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, t); };
  const v3 = (at, v) => at && gl.uniform3f(at, v[0], v[1], v[2]);
  /** Everything a program starts from: other code may have run since the last yield. */
  const begin = (prog, frame, w, h, { depth = false, blend = false } = {}) => {
    gl.useProgram(prog.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true); gl.frontFace(gl.CCW);
    if (depth) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); } else gl.disable(gl.DEPTH_TEST);
    if (blend) { gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); } else gl.disable(gl.BLEND);
    if (prog.at.grid) gl.uniform4i(prog.at.grid, nx, nz, ny, row);
  };
  const full = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const { sun, sky, ground } = job.light, sunView = viewFrom(SUN_DIR, job.box);

  // The sun's own view: what it reaches
  begin(k.depth, target([], sunMap), SUN, SUN, { depth: true });
  gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix4fv(k.depth.at.view, false, sunView.m);
  gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);

  /** Write finished sums into the volume. */
  const store = (back, seen) => {
    begin(k.pack, slices, nx, nz);
    bind(0, gl.TEXTURE_2D, back); bind(1, gl.TEXTURE_2D, seen);
    gl.uniform1i(k.pack.at.back, 0); gl.uniform1i(k.pack.at.sky, 1);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    for (let y = 0; y < ny; y++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, job.a, 0, y);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, job.b, 0, y);
      gl.uniform1i(k.pack.at.height, y);
      full();
    }
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, null, 0, 0);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, null, 0, 0);
  };

  /** What the lamps give, one after the other. */
  const light = function* (lamps) {
    const near = yield* sorted(geometry, job.box), CUBE = 256, walls = texture(gl.TEXTURE_CUBE_MAP, gl.DEPTH_COMPONENT24, CUBE, CUBE, 0, gl.LINEAR);
    trash.push(() => gl.deleteTexture(walls));
    compare(gl.TEXTURE_CUBE_MAP);
    const sides = SIDES.map((_, i) => target([], walls, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i)), va = gl.createVertexArray(), list = gl.createBuffer();
    trash.push(() => { gl.deleteVertexArray(va); gl.deleteBuffer(list); });
    gl.bindVertexArray(va);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, list);
    gl.bindVertexArray(null);
    const points3 = [nx, ny, nz], o = from.toArray();
    for (const [i, { at, to, light: color, size }] of lamps.entries()) {
      job.part = i / parts;
      const c = color.map((v) => v * job.light.lamps), reach = Math.min(REACH, Math.sqrt(Math.max(...c) / FAINT)), p = at.toArray();
      const lo = p.map((v, i) => Math.max(0, Math.floor((v - reach - o[i]) / pitch[i]))), hi = p.map((v, i) => Math.min(points3[i], Math.ceil((v + reach - o[i]) / pitch[i])));
      if (lo.some((v, i) => v >= hi[i])) continue;
      const found = near(p, reach);
      gl.bindVertexArray(va); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, found, gl.STREAM_DRAW);
      SIDES.forEach((side, i) => {
        if (to && to.dot(side[0]) < -0.99) return;   // (behind a flat one)
        begin(k.depth, sides[i], CUBE, CUBE, { depth: true });
        gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix4fv(k.depth.at.view, false, viewOut(at, side, reach));
        gl.bindVertexArray(va); gl.drawElements(gl.TRIANGLES, found.length, gl.UNSIGNED_INT, 0);
      });
      begin(k.lamp, lit, W, H, { blend: true });
      bind(0, gl.TEXTURE_CUBE_MAP, walls); gl.uniform1i(k.lamp.at.walls, 0);
      v3(k.lamp.at.from, o); v3(k.lamp.at.pitch, pitch); v3(k.lamp.at.lamp, p); v3(k.lamp.at.to, to ? to.toArray() : [0, 0, 0]); v3(k.lamp.at.light, c);
      gl.uniform1f(k.lamp.at.soft, Math.max(size, 0.75 * cell)); gl.uniform1f(k.lamp.at.reach, reach);
      gl.enable(gl.SCISSOR_TEST);
      for (let y = lo[1]; y < hi[1]; y++) { gl.scissor((y % row) * nx + lo[0], Math.floor(y / row) * nz + lo[2], hi[0] - lo[0], hi[2] - lo[2]); full(); }
      gl.disable(gl.SCISSOR_TEST);
      yield;
    }
  };
  [lit, sumTarget, pairs[0].f].forEach((f) => { begin(k.pack, f, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); });
  const burning = job.lamps.filter((l) => !l.night || job.light.name === 'night');
  const parts = burning.length + ALL;   // (how far it is, for a loading bar: job.part)
  if (burning.length && job.light.lamps > 0) yield* light(burning);
  store(lamplight, pairs[0].t[1]);   // (the first round's surfaces have the sun and the lamps)

  for (let round = 0, looked = 0; round < ROUNDS.length; round++) {
    // (the light thrown back starts again from the lamps', what is open stays and gets finer)
    const n = ROUNDS[round];
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, lit); gl.readBuffer(gl.COLOR_ATTACHMENT0);
    bind(0, gl.TEXTURE_2D, sums[0]); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H);
    for (let i = 0; i < n; i++) {
      const d = direction(i, n, round), view = viewFrom(d, job.box);
      // the map from up there, layer behind layer
      layers.forEach((layer, l) => {
        const { at } = k.draw;
        begin(k.draw, layer.f, SIZE, SIZE, { depth: true });
        gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix4fv(at.view, false, view.m); gl.uniformMatrix4fv(at.sunView, false, sunView.m);
        v3(at.sunDir, SUN_DIR.toArray()); v3(at.sunLight, sun); v3(at.airSky, sky); v3(at.airGround, ground); v3(at.airTint, [1, 1, 1]);
        v3(at.airFrom, from.toArray()); v3(at.airSize, [1 / span.x, 1 / span.y, 1 / span.z]); gl.uniform2f(at.airUse, 1, job.off);
        gl.uniform1i(at.first, l ? 0 : 1);
        bind(0, gl.TEXTURE_2D, l ? layers[l - 1].z : sums[0]); bind(1, gl.TEXTURE_2D, sunMap); bind(2, gl.TEXTURE_3D, job.a); bind(3, gl.TEXTURE_3D, job.b);
        gl.uniform1i(at.before, 0); gl.uniform1i(at.sunMap, 1); gl.uniform1i(at.airA, 2); gl.uniform1i(at.airB, 3);
        gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
      });
      // each point between two layers sees them, or the sky
      const { at } = k.gather;
      begin(k.gather, sumTarget, W, H, { blend: true });
      layers.forEach((layer, l) => { bind(l * 2, gl.TEXTURE_2D, layer.z); bind(l * 2 + 1, gl.TEXTURE_2D, layer.c); gl.uniform1i(at[`z${l}`], l * 2); gl.uniform1i(at[`c${l}`], l * 2 + 1); });
      gl.uniformMatrix4fv(at.view, false, view.m);
      v3(at.from, from.toArray()); v3(at.pitch, pitch); v3(at.dir, d.toArray()); v3(at.under, ground);
      gl.uniform1f(at.deep, view.deep); gl.uniform1f(at.near, 0.8 * cell); gl.uniform2f(at.share, 0.5 / n, 0.5 / ALL); gl.uniform1f(at.size, SIZE);
      full();
      job.part = (burning.length + looked + i) / parts;
      yield;
    }
    looked += n;
    let last = sums, turn = 0;
    const pass = (prog, part = 1) => {
      const { at } = prog, to = pairs[turn++ % 2];
      begin(prog, to.f, W, H);
      [last[0], last[1], sums[2]].forEach((t, i) => bind(i, gl.TEXTURE_2D, t));
      gl.uniform1i(at.back, 0); gl.uniform1i(at.sky, 1); if (at.walls) gl.uniform1i(at.walls, 2);
      if (at.part) gl.uniform1f(at.part, part);
      if (at.wallsPart) gl.uniform1f(at.wallsPart, ALL / looked);
      v3(at.skyLight, sky);
      full();
      last = to.t;
    };
    pass(k.smooth, ALL / looked); pass(k.smooth);
    // light mustn't leak through walls, nor the dark inside things show on them
    pass(k.clean);
    for (let i = 0; i < 4; i++) pass(k.grow);
    store(...last);
    yield;
  }
}

export const lightDone = (renderer, job) => job.failed || (job.done && job.epoch === renderer.properties);

/** Work on a volume: `n` directions more. True once it is done (or can't be: then the light is the same everywhere). */
export function stepLight(renderer, job, n, points) {
  if (lightDone(renderer, job)) return true;
  const gl = renderer.getContext();
  if (gl.isContextLost()) return false;
  if (job.epoch && job.epoch !== renderer.properties) Object.assign(job, { done: false, work: null, epoch: null, trash: null });
  const k = programs(renderer, gl);
  if (!k) { job.failed = true; return true; }
  const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
  if (!job.work) { job.work = bake(gl, k, job, points); job.epoch = renderer.properties; }
  const until = n === Infinity ? n : performance.now() + 5;   // (the first steps are the scripts' own work, up to 20 ms each: never several in a turn)
  for (let i = 0; i < n && !job.done && (!i || performance.now() < until); i++) job.done = job.work.next().done;
  if (job.done) { job.trash.forEach((f) => f()); Object.assign(job, { work: null, trash: null }); }
  // (three.js knows nothing of all this)
  gl.bindVertexArray(null);
  renderer.resetState();
  renderer.setRenderTarget(target, face, mip);
  return job.done;
}
