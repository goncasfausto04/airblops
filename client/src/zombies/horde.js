/**
 * The horde: zombie simulation on the zombies host, and the mirrored horde on
 * every other player's screen.
 *
 * Host: zombies come in at the map's entries (places/: climbing over railings
 * or barriers, walking out of doors, crawling up out of holes), then chase the
 * nearest standing player. Chasing uses flow fields (one per chased player,
 * refreshed as they move; see world/navigation.js), a straight run when the
 * player is in plain sight, and the map's elevated routes (stairs, the bus,
 * the jet bridge, the cabin) when a route serves the player's spot and no
 * closed debris lies on it. Anywhere else up high (a truck bed, a container,
 * a wing, a roof) they climb up at the nearest edge, and when the player goes
 * back down they drop off the edge where they climbed. Where there is no room to
 * climb they leap at the player from below. Zombies push each other apart, and
 * swing at players in reach.
 *
 * Clients rebuild the same list from the host's zstate snapshots and smooth it.
 * If the host leaves, adopt() turns the mirror into the simulation.
 *
 * A zombie: { id, pos, yaw, hp, maxHp, tier (0 walker, 1 runner, 2 sprinter, 3 bloater: rules.js
 * TIERS), speed, state ('climb' | 'rise' | 'chase' | 'scale' | 'attack' | 'dead'), dead, burst (a
 * bloater that burst: its body goes at once), anim, look (model.js newLook), hb (hit spheres) }
 *
 * API
 *   list, reset(), alive()
 *   spawn(round, players)                       host
 *   update(dt, ctx)                             host; ctx { players: [{ key, pos, standing }], onAttack(z, player), onGroan(z) }
 *   damage(z, dmg, hit) -> killed               host; hit { from, zone }: how it reacts and falls (motion.js)
 *   react(z, dmg, hit)                          only the reaction (a guest's own hits, before the host answers)
 *   kill(z)                                     death animation (host and clients)
 *   snapshot() -> number[]                      host -> zstate
 *   applySnapshot(numbers), updateMirror(dt, onGroan)   clients
 *   adopt()                                     client becomes host
 *   byId(id)
 */
import * as THREE from 'three';
import { ZSTATE_STRIDE } from '@shared/protocol.js';
import { Config } from '../core/config.js';
import { World } from '../world/index.js';
import { newLook } from './model.js';
import * as Motion from './motion.js';
import { placesFor } from './places/index.js';
import { CLIMB_SPEEDS, SPEEDS, ZM, speedTier, zombieHealth } from './rules.js';
import * as St from './stations.js';

const list = [];
const index = new Map();       // id -> zombie
let nextId = 1;
const fields = new Map();      // flow-field key -> { field, x, z, t }
let fieldBudget = 0, climbBudget = 0;
const entries = new Map();     // mapId -> entry points with their landing spots
const plans = new Map(), climbs = new Map(), leaps = new Map(), routeBlocks = new Map();   // route plans, climbing and leaping spots per elevated spot; blocked route segments
const _dir = new THREE.Vector3(), _step = new THREE.Vector3(), _a = new THREE.Vector3(), _ab = new THREE.Vector3(), _c = new THREE.Vector3(), _p = new THREE.Vector3(), _ray = new THREE.Vector3();
const RADIUS = 0.32, HEIGHT = 1.75, DOWN = new THREE.Vector3(0, -1, 0);
const now = () => performance.now() / 1000;
const _za = new THREE.Vector3(), _zb = new THREE.Vector3();
/**
 * Nothing solid between a zombie and its target at chest height: a zombie pressed against the other
 * side of a wall or a closed debris pile (0.9 m away through a 20 cm wall) mustn't swipe through it.
 * It stoops for someone lying under something (the edge of a roof under a footbridge).
 */
const swing = (z, t, from) => World.lineClear(_za.set(z.pos.x, z.pos.y + from, z.pos.z), _zb.set(t.pos.x, t.pos.y + (t.prone ? Config.PHYS.chestProne : 1.1), t.pos.z));
const inReach = (z, t, hop = 0) => swing(z, t, hop + 1.2) || (t.prone && swing(z, t, hop + 0.8));

/** Small seeded random generator, so every screen gives zombie #id the same look. */
function seeded(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Seconds to a zombie's next moan (a running runner or sprinter screams instead: Zombies' updateScreams). */
const groanGap = () => 2.5 + Math.random() * 5;

function create(id, tier) {
  const z = {
    id, tier, speed: SPEEDS[tier] * (0.92 + Math.random() * 0.16), hp: 100, maxHp: 100,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), velY: 0, yaw: 0, dead: false, deathT: 0, state: 'chase',
    climb: null, scale: null, climbedAt: null, descend: null, riseT: 0, target: null, retargetT: 0, route: null, attackT: 0, hitDone: false,
    stuckT: 0, stuckPos: new THREE.Vector3(), nudge: null, nudgeT: 0, groanT: 1 + Math.random() * 4,
    anim: { phase: Math.random() * 6, speed: 0, tier, attack: -1, climb: false, yOff: 0, fall: 0 },
    look: newLook(seeded(id), tier), hb: null,
    net: null, seen: 0
  };
  list.push(z);
  index.set(id, z);
  return z;
}

function remove(z) {
  const i = list.indexOf(z);
  if (i >= 0) list.splice(i, 1);
  index.delete(z.id);
}

function reset() {
  list.length = 0;
  index.clear();
  fields.clear(); plans.clear(); climbs.clear(); leaps.clear(); routeBlocks.clear();
  nextId = 1;
}

const alive = () => list.reduce((n, z) => n + (z.dead ? 0 : 1), 0);

// ---------------------------------------------------------------------------
// Spawning (host)
// ---------------------------------------------------------------------------
/** The map's entry points with their landing spots (worked out once the nav grid and the stations exist). */
function entryPoints() {
  const id = World.mapId();
  let e = entries.get(id);
  if (e) return e;
  e = placesFor(id).entries.map((p) => {
    const { y = 0, zone } = p;
    if (p.kind === 'rise') { const q = World.nearestFreePoint(p.x, p.z) || new THREE.Vector3(p.x, 0, p.z); return { kind: 'rise', x: q.x, y, z: q.z, zone }; }
    const land = World.nearestFreePoint(p.x1, p.z1) || new THREE.Vector3(p.x1, 0, p.z1);
    land.y = y;
    return { kind: p.kind, x: p.x0, y: p.y0 ?? y, z: p.z0, land, zone, top: p.top || 0, yaw: Math.atan2(-(land.x - p.x0), -(land.z - p.z0)) };
  });
  entries.set(id, e);
  return e;
}

/** Pick an entry near the players, but not right next to one, in an area that is open (St.zoneOpen). */
function pickEntry(players) {
  const standing = players.filter((p) => p.standing);
  const all = entryPoints().filter((e) => St.zoneOpen(e.zone));
  const weights = all.map((e) => {
    const x = e.land ? e.land.x : e.x, z = e.land ? e.land.z : e.z;
    const d = standing.reduce((m, p) => Math.min(m, Math.hypot(p.pos.x - x, p.pos.z - z)), 99);
    return d < 6 ? 0.05 : d < 32 ? 1 : 0.3;
  });
  let r = Math.random() * weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < all.length; i++) { r -= weights[i]; if (r <= 0) return all[i]; }
  return all[all.length - 1];
}

function spawn(round, players) {
  const z = create(nextId++, speedTier(round));
  if (nextId > 9000000) nextId = 1;
  z.hp = z.maxHp = Math.round(zombieHealth(round) * (z.tier === 3 ? ZM.bloat.hp : 1));
  const e = pickEntry(players);
  if (e.land) {          // over something (climb), or out of a door (walk)
    z.state = 'climb';
    const walk = e.kind === 'walk', dist = Math.hypot(e.land.x - e.x, e.land.z - e.z);
    z.climb = { walk, x0: e.x, y0: e.y, z0: e.z, x1: e.land.x, y1: e.land.y, z1: e.land.z, top: e.top, t: 0, dur: walk ? dist / 1.1 + Math.random() * 0.6 : 1.8 + Math.random() * 0.5 };
    z.pos.set(e.x, e.y, e.z);
    z.yaw = e.yaw;
  } else {
    z.state = 'rise';
    z.riseT = 0;
    z.pos.set(e.x, e.y, e.z);
    z.yaw = Math.random() * Math.PI * 2;
    z.anim.yOff = -1.7;
  }
  return z;
}

// ---------------------------------------------------------------------------
// Chasing (host)
// ---------------------------------------------------------------------------
/** Flow field toward (x, z) under `key`, refreshed when the goal moved or got old (a few per frame at most). */
function fieldTo(key, x, z) {
  let f = fields.get(key);
  const stale = !f || Math.hypot(f.x - x, f.z - z) > 1.2 || now() - f.t > 2;
  if (stale && (fieldBudget > 0 || !f)) {
    fieldBudget--;
    f = { field: World.flowField(x, z, f ? f.field : null), x, z, t: now() };
    fields.set(key, f);
  }
  return f.field;
}

/** Steer down the flow field toward (x, z) (straight at it if the field has no step). */
function flowTo(z, key, x, zz) {
  const step = World.flowStep(fieldTo(key, x, zz), z.pos.x, z.pos.z, _step);
  if (step) { steerTo(z, step.x, step.z); return true; }
  if (Math.hypot(x - z.pos.x, zz - z.pos.z) > 0.4) { steerTo(z, x, zz); return true; }
  return false;
}

/** Nothing that stops movement on the straight line a -> b? */
function walkClear(ax, ay, az, bx, by, bz) {
  _ray.set(bx - ax, by - ay, bz - az);
  const d = _ray.length();
  if (d < 1e-3) return true;
  _ray.multiplyScalar(1 / d);
  return !World.raycast(_c.set(ax, ay, az), _ray, d, 'move');
}

/** Can a zombie at a (feet) see b (feet) at chest height? */
const sight = (a, b) => walkClear(a.x, a.y + 1.0, a.z, b.x, b.y + 1.0, b.z);
/** ...or someone lying there (on a seat under the overhead bins)? */
const sightLow = (a, b) => walkClear(a.x, a.y + 1.0, a.z, b.x, b.y + 0.35, b.z);

/** The map's elevated routes and the horde's own (places/), with their points as vectors. */
const ownRoutes = new Map();
function elevated() {
  const id = World.mapId();
  if (!ownRoutes.has(id)) ownRoutes.set(id, (placesFor(id).routes || []).map((r) => ({ ...r, vec: r.pts.map((p) => new THREE.Vector3(...p)) })));
  return [...World.routes, ...ownRoutes.get(id)];
}

/**
 * A route's segments that something blocks (closed debris on the stairs, a barricaded door),
 * checked along each segment at knee and chest height (the knee's at 0.7 m: at 0.6 the bridge towers' own top
 * step counted as a block); refreshed every second or so.
 */
function blockedSegments(r) {
  let c = routeBlocks.get(r);
  if (!c || now() - c.t > 1.2) {
    const v = r.vec, b = [];
    for (let i = 0; i + 1 < v.length; i++) {
      const p = v[i], q = v[i + 1];
      b.push(!walkClear(p.x, p.y + 0.7, p.z, q.x, q.y + 0.7, q.z) || !walkClear(p.x, p.y + 1.3, p.z, q.x, q.y + 1.3, q.z));
    }
    c = { t: now(), b };
    routeBlocks.set(r, c);
  }
  return c.b;
}

/**
 * For a player up somewhere a route serves (stairs, the bus, a jet bridge, a cabin): the route,
 * the ground end to start from, and where to leave it (the point of the route nearest the player,
 * on their level or a little under it, and in sight of them). Cached briefly per spot. null: no route goes there.
 */
function routePlan(t) {
  const key = spotKey(t), hit = plans.get(key);
  if (hit && now() - hit.t < 1) return hit.plan;
  let plan = null, bd = 1e9;
  elevated().forEach((r) => {
    const v = r.vec, blocked = blockedSegments(r);
    for (let i = 0; i + 1 < v.length; i++) {
      const a = v[i], b = v[i + 1];
      _ab.subVectors(b, a);
      const L2 = _ab.lengthSq(), k = L2 > 0 ? Math.max(0, Math.min(1, _p.subVectors(t, a).dot(_ab) / L2)) : 0;
      const p = _p.copy(a).addScaledVector(_ab, k);   // (not _c: walkClear and ledgeAt use that)
      if (p.y < 1 || p.y - t.y > 1.2 || t.y - p.y > ABOVE) continue;
      const d = p.distanceTo(t);
      if (d >= bd || d > 16 || !(sight(p, t) || sightLow(p, t))) continue;
      // a ground end from which nothing blocks the way to segment i
      const ends = (r.deadEnd ? [0] : [0, v.length - 1]).filter((e) => v[e].y < 0.5 && (e <= i ? !blocked.slice(e, i).some(Boolean) : !blocked.slice(i + 1, e).some(Boolean)) && !blocked[i]);
      if (!ends.length || (d > ZM.leapRange && !walkable(p, t))) continue;   // (on a seat right beside it: they reach that from the route)
      bd = d;
      plan = { r, seg: i, exit: p.clone(), ends };
    }
  });
  if (plans.size > 300) plans.clear();
  plans.set(key, { t: now(), plan });
  return plan;
}

/** How far over a route's floor a player can stand and still be reached from it (a shelf, a window sill). */
const ABOVE = 2.2;

/**
 * Floor all the way along a -> b (feet): no drop over 0.9 m, no step up over 0.6 m (probed every 0.5 m), but for one
 * onto something up to 1.2 m high, a desk or a crate, which they climb (stepUp).
 */
function walkable(a, b) {
  const e = overLedge(b), d = Math.hypot(e.x - a.x, e.z - a.z), n = Math.ceil(d / 0.5);   // (b may hang over an edge: on a rail, a sill)
  let y = a.y, climbed = false, fx = a.x, fz = a.z;   // (fx, fz: the last floor)
  const level = () => b.y - y > -0.7 && b.y - y < (climbed ? 0.7 : ABOVE);   // (b may be the edge of something they climb or leap at from there)
  for (let i = 1; i <= n; i++) {
    const x = a.x + (e.x - a.x) * i / n, zz = a.z + (e.z - a.z) * i / n, f = ledgeAt(x, zz, y);
    const g = f === null ? (y < 1.2 ? 0 : null) : f;
    // a gap they can swing or leap across, if nothing climbs there
    if (g === null || y - g > 0.9) return Math.hypot(b.x - fx, b.z - fz) < ZM.attackReach && level() && climbSpot(b) === null;
    if (g - y > (climbed ? 0.6 : 1.2)) return false;
    if (g - y > 0.6) climbed = true;
    y = g; fx = x; fz = zz;
  }
  return level();
}

/** Distance from p to the segment a-b. */
function segDist(p, a, b) {
  _ab.subVectors(b, a);
  const L2 = _ab.lengthSq(), k = L2 > 0 ? Math.max(0, Math.min(1, _a.subVectors(p, a).dot(_ab) / L2)) : 0;
  return _a.copy(a).addScaledVector(_ab, k).distanceTo(p);
}

/** Spot key (0.5 m cells) for the plan and climb caches. */
const spotKey = (p) => `${World.mapId()}:${Math.round(p.x * 2)},${Math.round(p.y * 4)},${Math.round(p.z * 2)}`;

/**
 * Where to climb up beside an elevated spot p no route serves: from p out over whatever it stands
 * on, in every direction at once, to the nearest edge with free ground below it, nothing overhead
 * up to above that edge, and a clear way back across to p. Out to 12 m, for the middle of a wing.
 * Where the free ground is never right below the edge (a tank wider than its top), the nearest further out.
 * Each is worked out once per spot, a few per frame, cheapest tests first. Returns { x, z, y }
 * (y: the edge's height) | null (nowhere), or undefined (not worked out yet).
 */
const WAYS = 32, FURTHER = 1.25, MISSES = 3;
function climbSpot(p) {
  const key = spotKey(p), known = climbs.get(key);
  if (known !== undefined) return known && known.missed >= MISSES && p.y <= ZM.leapUp ? null : known;   // (they kept slipping off it: leap)
  if (climbBudget <= 0) return undefined;
  climbBudget--;
  let found = null, further = null;
  if (p.y <= ZM.climbMax) {
    const c = overLedge(p), ways = [];
    for (let i = 0; i < WAYS; i++) { const a = i * Math.PI * 2 / WAYS; ways.push({ ux: Math.cos(a), uz: Math.sin(a), y: p.y }); }   // y: the floor's height that way, so far
    for (let d = 0.5; d <= 12 && !found; d += 0.5) {
      for (const w of ways) {
        if (w.y === null) continue;
        const f = ledgeAt(c.x + w.ux * d, c.z + w.uz * d, w.y), top = w.y;
        if (f !== null && top - f <= 0.9) { w.y = f - top > 0.6 ? null : f; continue; }
        w.y = null;               // the floor ends here
        if (top < 1.0) continue;
        for (let k = d; k <= d + (further ? 0.5 : FURTHER) && !found; k += 0.25) {
          const x = c.x + w.ux * k, z = c.z + w.uz * k;
          if (!World.navFree(x, z)) continue;
          // the column it climbs: nothing in the way from the knees to above its head on the ledge
          if ([[0, 0], [0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]].some(([ox, oz]) => !walkClear(x + ox, 0.5, z + oz, x + ox, top + 1.9, z + oz))) continue;
          // and across from there to p (the head only to a swing short of them: they may be crouching under something)
          const h = Math.max(0, 1 - 1 / Math.hypot(p.x - x, p.z - z));
          if (!walkClear(x, top + 0.9, z, p.x, p.y + 0.9, p.z) && !walkClear(x, top + 0.9, z, p.x, p.y + 0.35, p.z)) continue;
          if (!walkClear(x, top + HEIGHT, z, x + (p.x - x) * h, top + (p.y - top) * h + HEIGHT, z + (p.z - z) * h)) continue;
          if (k <= d + 0.5) found = { x, z, y: top };
          else further ||= { x, z, y: top };
        }
        if (found) break;
      }
    }
  }
  if (climbs.size > 400) climbs.clear();
  climbs.set(key, found || further);
  return found || further;
}

/** p, or the nearest point with floor under it when p hangs over an edge or a corner. */
function overLedge(p) {
  if (ledgeAt(p.x, p.z, p.y) !== null) return p;
  for (let i = 0; i < 16; i++) {
    const r = i < 8 ? 0.2 : 0.35, a = i * Math.PI / 4, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = ledgeAt(x, z, p.y);
    if (y !== null && Math.abs(y - p.y) < 0.3) return { x, z };
  }
  return p;
}

/** Height of the surface something can stand on at (x, z), within 1.2 m of y; null if none. */
function ledgeAt(x, z, y, from = y + 1.2) {
  const hit = World.raycast(_c.set(x, from, z), DOWN, from - y + 1.2, 'move');
  if (!hit || !hit.collider) return null;
  const under = hit.collider.minY;
  return under > y + 0.8 ? ledgeAt(x, z, y, under) : hit.point.y;   // (something low overhead, a footbridge: look under it)
}

/** Steer toward a point on the same level; returns the unit direction in _dir. */
function steerTo(z, x, zz) {
  _dir.set(x - z.pos.x, 0, zz - z.pos.z);
  const d = _dir.length();
  if (d > 1e-4) _dir.multiplyScalar(1 / d);
  return d;
}

/** Follow the current route point by point, then off it to where the player is. */
function followRoute(z) {
  const R = z.route, pts = R.r.vec;
  if (R.idx === null) {           // past the last point: to the exit, then off the route
    if (steerTo(z, R.exit.x, R.exit.z) < 0.45) z.route = null;
    if (z.pos.y < Math.min(R.exit.y, pts[R.stop].y) - 1.3) z.route = null;   // fell off (this stretch may climb too: the slide)
    return true;
  }
  const p = pts[R.idx];
  if (!p) { z.route = null; return false; }
  if (steerTo(z, p.x, p.z) < 0.45) {
    if (R.idx !== R.stop) R.idx += R.dir;
    else if (R.exit) R.idx = null;
    else { z.route = null; return true; }
  }
  if (R.idx !== null) {
    const prev = pts[Math.max(0, Math.min(pts.length - 1, R.idx - R.dir))];
    if (z.pos.y < Math.min(pts[R.idx].y, prev.y) - 1.3) z.route = null;   // fell off
  }
  return true;
}

/** Start climbing up the column at `spot` beside elevated spot t. */
function startScale(z, spot, t) {
  const dx = t.x - spot.x, dz = t.z - spot.z, d = Math.hypot(dx, dz) || 1;
  z.state = 'scale';
  z.scale = { phase: 'up', spot, x: spot.x, z: spot.z, y1: spot.y ?? t.y, dx: dx / d, dz: dz / d, t: 0, yaw: Math.atan2(-dx, -dz), rate: CLIMB_SPEEDS[z.tier] * (0.9 + Math.random() * 0.2) };
  z.vel.set(0, 0, 0); z.velY = 0; z.route = null;
  z.climbedAt = { x: spot.x, z: spot.z };
}

/**
 * Stuck just below the target with a ledge in the way (a wing's edge beside a slide, a truck bed,
 * the end of a route that stops short): climb onto it, if there is headroom. true if it did.
 */
function stepUp(z, t) {
  const tp = t.pos, dy = tp.y - z.pos.y, dx = tp.x - z.pos.x, dz = tp.z - z.pos.z, d = Math.hypot(dx, dz);
  if (dy < 0.45 || dy > 3.2 || d > 4 || d < 0.1) return false;
  const ux = dx / d, uz = dz / d;
  // a ledge at the target's height, or a lower one on the way there, or a rail right in front
  for (const [k, y] of [[0.55, tp.y], [1, tp.y], [0.55, z.pos.y + 1], [1, z.pos.y + 1], [0.4, tp.y]]) {
    const top = ledgeAt(z.pos.x + ux * k, z.pos.z + uz * k, y);
    if (top === null || top < z.pos.y + 0.4 || top > z.pos.y + 3.2) continue;
    if (!walkClear(z.pos.x, z.pos.y + 1.0, z.pos.z, z.pos.x, top + 1.9, z.pos.z)) continue;
    if (!World.lineClear(_za.set(z.pos.x, top + 0.7, z.pos.z), _zb.set(z.pos.x + ux * k, top + 0.7, z.pos.z + uz * k))) continue;   // (not one behind a wall)
    startScale(z, { x: z.pos.x, z: z.pos.z, y: top }, tp);
    return true;
  }
  return false;
}

/**
 * A player standing just out of reach on something no zombie can climb onto (a wheel or a truck's roof
 * under a wing, a ledge a foot wide): they leap and swing from below. Returns the upward speed that has
 * them at the right height when the blow lands, or 0. Never at a player in mid-jump: jumping still
 * dodges a swing.
 */
function leap(z, t, flat) {
  const up = t.pos.y - z.pos.y, hop = up - 0.9;
  if (flat > ZM.leapRange || up < 1.0 || up > ZM.leapUp || z.velY !== 0) return 0;
  if (!World.resolveMovement(_p.copy(t.pos), Config.PHYS.playerRadius, 0.5, 0).grounded) return 0;
  if (t.pos.y > 1.3 && (climbSpot(t.pos) !== null || (z.pos.y < 0.8 && routePlan(t.pos)))) return 0;
  if (!walkClear(z.pos.x, z.pos.y + 1, z.pos.z, z.pos.x, z.pos.y + hop + HEIGHT, z.pos.z) || !inReach(z, t, hop)) return 0;
  return hop / ZM.attackWindup + Config.PHYS.gravity * ZM.attackWindup / 2;
}

/**
 * Where to leap from at a player nothing leads or climbs to: the ground nearest them with nothing in the way of
 * the swing (the nearest of all can be behind a wall). null if there is none, undefined if not worked out yet.
 */
function leapSpot(t) {
  const p = t.pos, key = `${spotKey(p)}${t.prone ? 'p' : ''}`;
  if (leaps.has(key)) return leaps.get(key);
  if (climbBudget <= 0) return undefined;
  climbBudget--;
  let found = null, bd = ZM.leapRange - 0.1;
  for (const gap of [0.25, 0.125]) {   // (the finer one where the only ground is a strip along a wall or a stair)
    for (let dx = -1.5; dx <= 1.5; dx += gap) for (let dz = -1.5; dz <= 1.5; dz += gap) {
      const d = Math.hypot(dx, dz), x = p.x + dx, z = p.z + dz;
      if (d >= bd || !World.navFree(x, z)) continue;
      const y = ledgeAt(x, z, 0) ?? 0, hop = p.y - y - 0.9;
      if (p.y - y > ZM.leapUp || !walkClear(x, y + 1, z, x, y + hop + HEIGHT, z) || !inReach({ pos: { x, y, z } }, t, hop)) continue;
      bd = d; found = { x, z };
    }
    if (found || p.y > ZM.leapUp) break;
  }
  if (leaps.size > 400) leaps.clear();
  leaps.set(key, found);
  return found;
}

/** Climbing: up the column, then over the edge onto the ledge (vault: a hop off a ledge, down). */
function updateScale(z, dt) {
  const s = z.scale, a = z.anim;
  a.climb = s.phase !== 'vault'; a.speed = 1; a.phase += dt * 4;
  if (s.phase === 'up') {
    z.pos.y = Math.min(s.y1 + 0.05, z.pos.y + s.rate * dt);
    const k = Math.min(1, dt * 6);
    z.pos.x += (s.x - z.pos.x) * k; z.pos.z += (s.z - z.pos.z) * k;
    turnTo(z, s.yaw, dt, 6);
    if (z.pos.y >= s.y1 + 0.05 - 1e-4) { s.phase = 'over'; s.t = 0; }
  } else if (s.phase === 'over') {
    s.t += dt;
    z.pos.x += s.dx * 1.3 * dt; z.pos.z += s.dz * 1.3 * dt;
    const res = World.resolveMovement(z.pos, RADIUS, HEIGHT, 0);
    if (res.grounded && res.floorY > s.y1 - 0.4) z.pos.y = res.floorY;
    const up = res.grounded && res.floorY > s.y1 - 0.4;
    if (!up && s.t > 1.5) s.spot.missed = (s.spot.missed || 0) + 1;
    if (up || s.t > 1.5) { z.state = 'chase'; z.scale = null; z.velY = 0; a.climb = false; }
  } else {                        // vault: over whatever is in the way, to the spot where it drops
    s.t = Math.min(1, s.t + dt / s.dur);
    z.pos.set(s.x0 + (s.x1 - s.x0) * s.t, s.y0 + 0.8 * 4 * s.t * (1 - s.t), s.z0 + (s.z1 - s.z0) * s.t);
    if (s.t >= 1) { z.state = 'chase'; z.scale = null; z.velY = 0; }
  }
}

/** Desired walking direction for a chasing zombie (in _dir); false to stand still. */
function chaseDir(z) {
  const t = z.target.pos;
  const dy = t.y - z.pos.y;
  if (z.route && z.route.exit && (z.route.exit.y - t.y > 1.3 || t.y - z.route.exit.y > ABOVE + 0.1)) z.route = null;   // they left that level
  if (z.route) return followRoute(z);
  // Plain sight on the same level: run straight at them
  const flat = Math.hypot(t.x - z.pos.x, t.z - z.pos.z);
  if (Math.abs(dy) < 0.9 && flat < 8 && sight(z.pos, t)) { steerTo(z, t.x, t.z); return true; }
  const grounded = z.pos.y < 0.8;
  // Player up somewhere, zombie on the ground: by a route if one serves the spot, else climb up beside them
  if (t.y > 1.3 && grounded) {
    const plan = routePlan(t);
    if (plan) {
      const pts = plan.r.vec;
      const entry = plan.ends.reduce((a, b) => (pts[a].distanceTo(z.pos) < pts[b].distanceTo(z.pos) ? a : b));
      const foot = pts[entry];
      if (Math.hypot(foot.x - z.pos.x, foot.z - z.pos.z) < 1.0) {
        const dir = entry <= plan.seg ? 1 : -1, stop = dir > 0 ? plan.seg : plan.seg + 1;
        z.route = { r: plan.r, idx: entry === stop ? null : entry + dir, dir, stop, exit: plan.exit };
        return followRoute(z);
      }
      return flowTo(z, `R:${plan.r.name}:${entry}`, foot.x, foot.z);
    }
    const spot = climbSpot(t);
    if (spot) {
      if (Math.hypot(spot.x - z.pos.x, spot.z - z.pos.z) < 0.5) { startScale(z, spot, t); return false; }
      return flowTo(z, `C:${spot.x.toFixed(1)},${spot.z.toFixed(1)}`, spot.x, spot.z);
    }
    const from = leapSpot(z.target);
    if (from) return flowTo(z, `L:${from.x.toFixed(1)},${from.z.toFixed(1)}`, from.x, from.z);
    return flowTo(z, z.target.key, t.x, t.z);      // (nowhere to climb or leap from: wait below them)
  }
  if (!grounded) {
    // Up here with them, or they are higher (a sloping wing): straight at them
    if (dy > -0.9) { z.descend = null; steerTo(z, t.x, t.z); return true; }
    // They are lower: back down the route we stand on, or off the edge where we climbed up
    let best = null, bd = 1.6;
    elevated().forEach((r) => {
      for (let i = 0; i + 1 < r.vec.length; i++) { const d = segDist(z.pos, r.vec[i], r.vec[i + 1]); if (d < bd) { bd = d; best = { r, i }; } }
    });
    if (best) {
      // on segment i..i+1: on to the nearer ground end the way down is open to (not past closed debris)
      const pts = best.r.vec, blocked = blockedSegments(best.r), i = best.i;
      const ends = (best.r.deadEnd ? [0] : [0, pts.length - 1])
        .filter((e) => pts[e].y < 0.5 && (e <= i ? !blocked.slice(e, i).some(Boolean) : !blocked.slice(i + 1, e).some(Boolean)));
      if (ends.length) {
        const end = ends.reduce((a, b) => (Math.abs(a - i) < Math.abs(b - i) ? a : b));
        const dir = end > i ? 1 : -1;
        z.route = { r: best.r, idx: dir > 0 ? i + 1 : i, dir, stop: end, exit: null };
        return followRoute(z);
      }
    }
    const near = z.climbedAt && Math.hypot(z.climbedAt.x - z.pos.x, z.climbedAt.z - z.pos.z) < 8;
    const spot = near ? z.climbedAt : climbSpot(z.pos);
    if (spot) { z.descend = spot; steerTo(z, spot.x, spot.z); return true; }
    steerTo(z, t.x, t.z); return true;
  }
  // Same level elsewhere: down the flow field toward the player
  if (flowTo(z, z.target.key, t.x, t.z)) return true;
  return false;
}

function pickTarget(z, players) {
  let best = null, bd = 1e9;
  for (const p of players) {
    if (!p.standing) continue;
    const d = Math.hypot(p.pos.x - z.pos.x, p.pos.z - z.pos.z) + Math.abs(p.pos.y - z.pos.y) * 3;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function move(z, dt, speed) {
  const acc = Math.min(1, dt * (z.tier === 2 ? 7 : 5));
  z.vel.x += (_dir.x * speed - z.vel.x) * acc;
  z.vel.z += (_dir.z * speed - z.vel.z) * acc;
  z.pos.x += z.vel.x * dt; z.pos.z += z.vel.z * dt;
  z.velY -= Config.PHYS.gravity * dt; z.pos.y += z.velY * dt;
  const res = World.resolveMovement(z.pos, RADIUS, HEIGHT, z.velY);
  z.velY = res.velY;
  const b = World.bounds;
  z.pos.x = Math.max(b.minX + 0.4, Math.min(b.maxX - 0.4, z.pos.x));
  z.pos.z = Math.max(b.minZ + 0.4, Math.min(b.maxZ - 0.4, z.pos.z));
}

/** Does it fit a step further the way it is going (_dir)? */
function roomAhead(z) {
  _p.copy(z.pos).addScaledVector(_dir, 0.3);
  const { x, z: zz } = _p;
  World.resolveMovement(_p, RADIUS, HEIGHT, 0);
  return Math.hypot(_p.x - x, _p.z - zz) < 0.1;
}

function turnTo(z, yaw, dt, rate = 6) {
  let d = yaw - z.yaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  z.yaw += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
}

function updateDead(z, dt) {
  if (z.burst) return false;   // a bloater that burst leaves no body
  z.deathT += dt;
  if (z.pos.y > 0.01) { z.velY -= Config.PHYS.gravity * dt; z.pos.y += z.velY * dt; const r = World.resolveMovement(z.pos, 0.2, 0.4, z.velY); z.velY = r.velY; }
  if (z.deathT > 2.2) z.anim.yOff = -(z.deathT - 2.2) * 0.7;
  return z.deathT < 3.4;
}

function update(dt, ctx) {
  fieldBudget = 3; climbBudget = 2;
  for (let i = list.length - 1; i >= 0; i--) {
    const z = list[i], a = z.anim;
    Motion.step(z, dt);
    if (z.dead) { if (!updateDead(z, dt)) remove(z); continue; }
    if ((z.groanT -= dt) <= 0) { z.groanT = groanGap(z); ctx.onGroan?.(z); }
    let speed = 0;
    if (z.state === 'climb') {
      const c = z.climb;
      c.t = Math.min(1, c.t + dt / c.dur);
      z.pos.set(c.x0 + (c.x1 - c.x0) * c.t, c.y0 + (c.y1 - c.y0) * c.t + c.top * 4 * c.t * (1 - c.t), c.z0 + (c.z1 - c.z0) * c.t);
      a.climb = !c.walk && c.t < 0.75;
      a.speed = c.walk ? 1.1 : 1;
      a.phase += dt * (c.walk ? 3.4 : 5);
      if (c.t >= 1) { z.state = 'chase'; z.pos.y = c.y1; z.velY = 0; a.climb = false; }
      continue;
    }
    if (z.state === 'rise') {
      z.riseT += dt;
      const k = Math.min(1, z.riseT / 1.5);
      a.yOff = -1.7 * (1 - k) * (1 - k);
      a.climb = true; a.phase += dt * 4;
      if (k >= 1) { z.state = 'chase'; a.yOff = 0; a.climb = false; }
      continue;
    }
    if (z.state === 'scale') { updateScale(z, dt); continue; }
    // Pick (or keep) the nearest standing player
    if ((z.retargetT -= dt) <= 0 || !z.target || !z.target.standing) {
      z.retargetT = 0.8 + Math.random() * 0.6;
      const t = pickTarget(z, ctx.players);
      if (t !== z.target) z.route = null;
      z.target = t;
    }
    if (z.state === 'attack') {
      z.attackT += dt;
      a.attack = z.attackT / ZM.attackTime;
      const t = z.target;
      if (t) turnTo(z, Math.atan2(-(t.pos.x - z.pos.x), -(t.pos.z - z.pos.z)), dt, 8);
      if (!z.hitDone && z.attackT >= ZM.attackWindup) {
        z.hitDone = true;
        if (t && t.standing && Math.hypot(t.pos.x - z.pos.x, t.pos.z - z.pos.z) < ZM.attackReach && Math.abs(t.pos.y - z.pos.y) < 1.2 && inReach(z, t)) ctx.onAttack(z, t);
      }
      if (z.attackT >= ZM.attackTime) { z.state = 'chase'; a.attack = -1; }
      move(z, dt, 0);
    } else if (z.target) {
      const t = z.target;
      const flat = Math.hypot(t.pos.x - z.pos.x, t.pos.z - z.pos.z);
      const hop = leap(z, t, flat);
      if (hop || (flat < (z.barred ? ZM.leapRange : ZM.attackRange) && Math.abs(t.pos.y - z.pos.y) < 1.0 && inReach(z, t))) {
        z.state = 'attack'; z.attackT = 0; z.hitDone = false; z.vel.multiplyScalar(0.3);
        if (hop) z.velY = hop;
        ctx.onSwing?.(z);
        continue;
      }
      if (z.nudge && (z.nudgeT -= dt) > 0) { _dir.copy(z.nudge); speed = z.speed * 0.8; }
      else if (chaseDir(z)) speed = z.speed;
      move(z, dt, speed);
      if (speed > 0) turnTo(z, Math.atan2(-z.vel.x, -z.vel.z), dt, z.tier === 2 ? 9 : 5);
      // Stuck on something: sidestep for a moment
      z.stuckT += dt;
      if (z.stuckT > 1.2) {
        // Up there with something between them that it can't get under or past, but can swing by: from where it is
        z.barred = speed > 0 && t.pos.y > 1.3 && z.stuckPos.distanceTo(z.pos) < 0.25 && !roomAhead(z);
        if (speed > 0 && z.stuckPos.distanceTo(z.pos) < 0.25 && z.descend && z.pos.y > 0.8 && t.pos.y < z.pos.y - 0.9 && Math.hypot(z.descend.x - z.pos.x, z.descend.z - z.pos.z) < 3) {
          // Stuck at the edge it wants to drop from (a parapet, a rail): hop over it
          z.state = 'scale';
          z.scale = { phase: 'vault', x0: z.pos.x, z0: z.pos.z, y0: z.pos.y, x1: z.descend.x, z1: z.descend.z, t: 0, dur: 0.7 };
          z.descend = null; z.climbedAt = null;
        } else if (speed > 0 && z.stuckPos.distanceTo(z.pos) < 0.25 && stepUp(z, t)) {
          // (climbing onto the ledge in its way)
        } else if (speed > 0 && z.stuckPos.distanceTo(z.pos) < 0.25) {
          const side = Math.random() < 0.5 ? 1 : -1;
          z.nudge = new THREE.Vector3(-_dir.z * side, 0, _dir.x * side).add(_a.copy(_dir).multiplyScalar(-0.3)).normalize();
          z.nudgeT = 0.6; z.route = null;
        }
        z.stuckT = 0; z.stuckPos.copy(z.pos);
      }
    } else {
      move(z, dt, 0);
    }
    a.speed = Math.hypot(z.vel.x, z.vel.z);
    Motion.cadence(z, dt);
  }
  separate();
}

/** Push overlapping zombies apart (they crowd, but do not stand inside each other). */
function separate() {
  const n = list.length, min = 0.62;
  for (let i = 0; i < n; i++) {
    const a = list[i];
    if (a.dead || a.state === 'climb' || a.state === 'rise') continue;
    for (let j = i + 1; j < n; j++) {
      const b = list[j];
      if (b.dead || b.state === 'climb' || b.state === 'rise' || Math.abs(a.pos.y - b.pos.y) > 1) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), push = (min - d) / 2 / d;
      a.pos.x -= dx * push; a.pos.z -= dz * push;
      b.pos.x += dx * push; b.pos.z += dz * push;
    }
  }
}

// ---------------------------------------------------------------------------
// Damage and death
// ---------------------------------------------------------------------------
/** Host: apply damage. Returns true if this killed the zombie. */
const react = (z, dmg, hit) => Motion.react(z, { ...hit, power: dmg / z.maxHp });

function damage(z, dmg, hit) {
  if (!z || z.dead) return false;
  react(z, dmg, hit);
  z.hp -= dmg;
  if (z.hp > 0) return false;
  kill(z);
  return true;
}

function kill(z) {
  if (z.dead) return;
  z.dead = true; z.state = 'dead'; z.deathT = 0; z.hp = 0;
  z.anim.attack = -1; z.anim.climb = false; z.velY = 0;
  if (z.anim.yOff < 0) z.anim.yOff = Math.min(0, z.anim.yOff);
}

const byId = (id) => index.get(id);

// ---------------------------------------------------------------------------
// Network
// ---------------------------------------------------------------------------
/** Host: the horde as numbers (ZSTATE_STRIDE per zombie; see protocol.js). */
function snapshot() {
  const out = [];
  for (const z of list) {
    if (out.length >= ZSTATE_STRIDE * 24) break;
    const a = z.anim;
    const flags = z.tier | (a.climb ? 4 : 0) | (a.attack >= 0 ? 8 : 0) | (z.state === 'rise' ? 16 : 0) | (z.dead ? 32 : 0);
    out.push(z.id, Math.round(z.pos.x * 10), Math.round((z.pos.y + (z.dead ? 0 : a.yOff)) * 10), Math.round(z.pos.z * 10),
      Math.round(z.yaw * 100), Math.max(0, Math.round(z.hp)), flags);
  }
  return out;
}

/** Client: bring the mirrored horde up to date with a snapshot. */
function applySnapshot(arr) {
  const t = now();
  for (let i = 0; i + ZSTATE_STRIDE <= arr.length; i += ZSTATE_STRIDE) {
    const [id, x, y, zz, yaw, hp, flags] = arr.slice(i, i + ZSTATE_STRIDE);
    let z = index.get(id);
    if (!z) {
      if (flags & 32) continue;   // already dead when we first hear of it
      z = create(id, flags & 3);
      z.pos.set(x / 10, y / 10, zz / 10); z.yaw = yaw / 100;
    }
    z.net = { x: x / 10, y: y / 10, z: zz / 10, yaw: yaw / 100, flags };
    // (hurt by someone else: a guest's own hits showed at once)
    if (hp < z.hp && Motion.lastHit(z) > 0.35) react(z, z.hp - hp);
    z.hp = hp; z.maxHp = Math.max(z.maxHp, hp);
    z.seen = t;
    if (flags & 32) kill(z);
  }
  for (let i = list.length - 1; i >= 0; i--) {
    const z = list[i];
    if (!z.dead && t - z.seen > 0.6) remove(z);
  }
}

/** Client: smooth toward the latest snapshot and animate. */
function updateMirror(dt, onGroan) {
  for (let i = list.length - 1; i >= 0; i--) {
    const z = list[i], a = z.anim, n = z.net;
    Motion.step(z, dt);
    if (z.dead) { if (!updateDead(z, dt)) remove(z); continue; }
    if (!n) continue;
    const px = z.pos.x, pz = z.pos.z, k = Math.min(1, dt * 12);
    z.pos.x += (n.x - z.pos.x) * k; z.pos.y += (n.y - z.pos.y) * k; z.pos.z += (n.z - z.pos.z) * k;
    let d = n.yaw - z.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    z.yaw += d * k;
    const sp = Math.hypot(z.pos.x - px, z.pos.z - pz) / Math.max(dt, 1e-4);
    a.speed += (sp - a.speed) * Math.min(1, dt * 8);
    a.climb = !!(n.flags & (4 | 16));
    if (n.flags & 8) { if (a.attack < 0) a.attack = 0; a.attack = Math.min(1, a.attack + dt / ZM.attackTime); } else a.attack = -1;
    Motion.cadence(z, dt);
    if ((z.groanT -= dt) <= 0) { z.groanT = groanGap(z); onGroan?.(z); }
  }
}

/** Client -> host: the mirrored zombies become simulated ones where they stand. */
function adopt() {
  for (const z of list) {
    if (z.dead) continue;
    z.state = 'chase'; z.climb = null; z.scale = null; z.route = null; z.target = null; z.velY = 0;
    z.anim.yOff = 0; z.anim.climb = false; z.anim.attack = -1;
    const b = World.bounds, m = 1.5;
    if (z.pos.x < b.minX + m || z.pos.x > b.maxX - m || z.pos.z < b.minZ + m || z.pos.z > b.maxZ - m) {   // was still coming in: put it down inside
      const p = World.nearestFreePoint(Math.max(b.minX + 3, Math.min(b.maxX - 3, z.pos.x)), Math.max(b.minZ + 3, Math.min(b.maxZ - 3, z.pos.z)));
      if (p) z.pos.copy(p);
    }
    z.pos.y = Math.max(0, z.pos.y);
    z.hp = Math.max(1, z.hp);
  }
  nextId = list.reduce((m, z) => Math.max(m, z.id + 1), nextId);
}

export const Horde = { list, reset, alive, spawn, update, damage, kill, snapshot, applySnapshot, updateMirror, adopt, byId, react };
