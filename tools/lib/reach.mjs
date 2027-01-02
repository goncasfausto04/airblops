/**
 * Everywhere a player can get to on a map, worked out from its colliders (match/zones.mjs, match/highspots.mjs).
 *
 *   const { colliders, bounds } = await readColliders(page);         what stops movement right now
 *   const { nodes, near, way } = flood(colliders, bounds, from, PHYS);
 *
 * flood walks, crouches, crawls and jumps from `from` ({ x, z }) with a copy of World.resolveMovement, at up to the
 * fastest speed there is and in 16 directions, so it reaches a bit more than a real player does. nodes: { x, y, z, prev,
 * how, slips (he passes there, sliding off a rail, but can't stay) }; near({ x, z }): a node within 0.7 m below 2 m; way(node): the last steps of how it got there.
 */

/** The map's colliders that stop movement, and its bounds. */
export const readColliders = (page) => page.evaluate(() => {
  const { World } = window.airblops, b = World.bounds;
  return {
    bounds: { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ },
    colliders: World.colliders.filter((c) => c.move).map(({ cx, cz, hx, hz, cos, sin, minY, maxY, aabbMinX, aabbMaxX, aabbMinZ, aabbMaxZ, thin }) => ({ cx, cz, hx, hz, cos, sin, minY, maxY, aabbMinX, aabbMaxX, aabbMinZ, aabbMaxZ, thin: !!thin }))
  };
});

export function flood(colliders, bounds, from, PH) {
  const R = PH.playerRadius, FR = R * 0.7, DT = 1 / 60, CELL = 0.25, SLIDE_OFF = 3, SLIDE_TIME = 0.25;
  const STAND = PH.standHeight, CROUCH = PH.crouchHeight, PRONE = PH.proneHeight;
  const TOP = 6 * 0.8 * PH.sprintMult * 1.08 * 1.2;       // sprinting with a pistol and the power-up
  const grid = new Map(), B = 2, at = (x, z) => Math.floor(x / B) * 4096 + Math.floor(z / B);
  for (const c of colliders) {
    for (let x = Math.floor((c.aabbMinX - 0.6) / B); x <= Math.floor((c.aabbMaxX + 0.6) / B); x++) {
      for (let z = Math.floor((c.aabbMinZ - 0.6) / B); z <= Math.floor((c.aabbMaxZ + 0.6) / B); z++) {
        const k = x * 4096 + z; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c);
      }
    }
  }
  const none = [], around = (p) => grid.get(at(p.x, p.z)) || none;
  const under = (c, p, fr) => {
    if (p.x + fr <= c.aabbMinX || p.x - fr >= c.aabbMaxX || p.z + fr <= c.aabbMinZ || p.z - fr >= c.aabbMaxZ) return false;
    const dx = p.x - c.cx, dz = p.z - c.cz;
    return Math.abs(dx * c.cos - dz * c.sin) < c.hx + fr && Math.abs(dx * c.sin + dz * c.cos) < c.hz + fr;
  };
  const room = (p, y, h, step) => !around(p).some((c) => c.maxY > y + step && c.minY < y + h - 0.04 && under(c, p, FR));
  /** World.resolveMovement (client/src/world/physics.js), line for line, as the player calls it: vx, vz and rails are its `slide`. */
  function resolve(p, h, vy, vx, vz, rails) {
    let eased = false;
    const step = h === PRONE ? 0.28 : PH.stepHeight, list = around(p);
    for (const c of list) {
      if (p.y + h <= c.minY + 0.04 || p.y >= c.maxY - step) continue;
      if (p.x + R <= c.aabbMinX || p.x - R >= c.aabbMaxX || p.z + R <= c.aabbMinZ || p.z - R >= c.aabbMaxZ) continue;
      if (vy > 0 && p.y < c.minY && p.y + h - c.minY < 0.04 + vy * 0.05 && under(c, p, FR)) continue;
      const dx = p.x - c.cx, dz = p.z - c.cz;
      let lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
      const x = Math.max(-c.hx, Math.min(c.hx, lx)), z = Math.max(-c.hz, Math.min(c.hz, lz)), ex = lx - x, ez = lz - z, q = ex * ex + ez * ez;
      if (q >= R * R) continue;
      const fromX = lx, fromZ = lz;
      if (q > 1e-8) { const d = Math.sqrt(q); lx += (ex / d) * (R - d); lz += (ez / d) * (R - d); }
      else {
        const px = c.hx - Math.abs(lx) + R, pz = c.hz - Math.abs(lz) + R;
        if (px < pz) lx += lx >= 0 ? px : -px; else lz += lz >= 0 ? pz : -pz;
      }
      if (c.thin) {
        if (p.y - vy * DT >= c.maxY - step) rails.set(c, SLIDE_TIME);
        const left = rails.get(c) || 0, px = lx - fromX, pz = lz - fromZ, push = Math.hypot(px, pz);
        const into = -((vx * c.cos - vz * c.sin) * px + (vx * c.sin + vz * c.cos) * pz) / push, most = (Math.max(0, into) + SLIDE_OFF) * DT;
        if (left > 0 && push > most) { lx = fromX + px * most / push; lz = fromZ + pz * most / push; rails.set(c, left - DT); eased = true; }
      }
      p.x = c.cx + lx * c.cos + lz * c.sin; p.z = c.cz - lx * c.sin + lz * c.cos;
    }
    if (!eased) rails.clear();
    let floor = 0, level = 0;
    for (const c of around(p)) {
      if (!under(c, p, FR)) continue;
      if (c.maxY <= p.y + step && c.maxY > floor && !c.thin) floor = c.maxY;
      if (c.maxY <= p.y + 1e-3 && c.maxY > level && !c.thin) level = c.maxY;
      if (vy > 0 && p.y + h > c.minY && p.y < c.minY) { p.y = c.minY - h; vy = 0; }
    }
    if (floor > level && !room(p, floor, h, step)) floor = level;
    let on = false;
    if (p.y <= floor + 0.06 && vy <= 0) { p.y = floor; vy = 0; on = true; }
    return { vy, on, floor, eased };
  }
  const canRise = (p, h) => !around(p).some((c) => {
    if (c.maxY <= p.y + PH.stepHeight || c.minY >= p.y + h - 0.04 || !under(c, p, R)) return false;
    const dx = p.x - c.cx, dz = p.z - c.cz, x = Math.max(0, Math.abs(dx * c.cos - dz * c.sin) - c.hx), z = Math.max(0, Math.abs(dx * c.sin + dz * c.cos) - c.hz);
    return x * x + z * z < R * R - 1e-8;
  });

  const seen = new Set(), nodes = [], cells = new Map();
  /** slips: a rail he came down on is still pushing him off, so he passes there but can't stay. */
  const visit = (p, prev, how, slips = false) => {
    const gx = Math.round(p.x / CELL), gz = Math.round(p.z / CELL), k = `${gx},${gz},${Math.round(p.y * 8)}${slips ? 's' : ''}`;
    if (seen.has(k)) return;
    seen.add(k);
    const n = { x: p.x, y: p.y, z: p.z, prev, how, slips };
    nodes.push(n);
    const c = `${Math.round(p.x)},${Math.round(p.z)}`; if (!cells.has(c)) cells.set(c, []); cells.get(c).push(n);
  };
  const dirs = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
  /** Move until the feet are on something (`far` metres of walking, or a whole jump or fall). */
  const go = (n, [dx, dz], speed, h, vy, how) => {
    const p = { x: n.x, y: n.y, z: n.z }, rails = new Map();
    for (let t = 0, walked = 0; t < 150; t++) {
      const v0 = vy; vy -= PH.gravity * DT;
      p.x += dx * speed * DT; p.y += vy * DT; p.z += dz * speed * DT; walked += speed * DT;
      const r = resolve(p, h, vy, dx * speed, dz * speed, rails); vy = r.vy;
      const x = Math.max(bounds.minX + 0.4, Math.min(bounds.maxX - 0.4, p.x)), z = Math.max(bounds.minZ + 0.4, Math.min(bounds.maxZ - 0.4, p.z)), edge = x !== p.x || z !== p.z;
      p.x = x; p.z = z;
      if (edge && r.on && !resolve({ ...p, y: p.y - PH.gravity * DT * DT }, h, -PH.gravity * DT, 0, 0, new Map()).on) continue;   // (the map's edge holds him off what he landed on: he falls)
      if (r.on && (how === 'jump' ? v0 <= 0 : walked >= CELL * 1.3)) { visit(p, n, how, r.eased); return; }
    }
  };
  visit({ x: from.x, y: 0.5, z: from.z }, null, 'start');
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i], up = canRise(n, STAND), mid = up || canRise(n, CROUCH);
    for (const d of dirs) {
      if (up) go(n, d, 5, STAND, 0, 'walk'); else if (mid) go(n, d, 2.5, CROUCH, 0, 'crouch');
      if (n.y > 0.9 || !mid) go(n, d, 1.2, PRONE, 0, 'crawl');
      if (up) {
        go(n, d, TOP, STAND, 0, 'walk');                 // (off an edge at a run)
        for (const v of [1.5, 4, TOP]) for (const h of [STAND, CROUCH]) go(n, d, v, h, PH.jumpSpeed, 'jump');
      }
    }
  }
  return {
    nodes,
    near(s) {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const n of cells.get(`${Math.round(s.x) + a},${Math.round(s.z) + b}`) || []) if (Math.hypot(n.x - s.x, n.z - s.z) < 0.7 && n.y < 2) return n;
      return null;
    },
    way(n) {
      const out = [];
      for (let m = n; m; m = m.prev) out.push(m);
      return out.reverse().filter((m, i, a) => !i || i === a.length - 1 || m.how !== 'walk' || a[i + 1].how !== 'walk' || Math.abs(m.y - a[i - 1].y) > 0.3)
        .map((m) => `${m.how} (${m.x.toFixed(1)}, ${m.y.toFixed(1)}, ${m.z.toFixed(1)})`).slice(-9).join(' > ');
    },
  };
}
