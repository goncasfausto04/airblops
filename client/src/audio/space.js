/**
 * The listener's surroundings. createSpace(ctx, master, reverb) makes two shared
 * first reflections and the outside ambience path. listen() tracks the camera,
 * probe() uses the world's boolean shot tests, place() handles a source relative
 * to the camera. Offline renders can supply a room without loading a map.
 */
// Delay in seconds, level and high cut in Hz. A close metal wall in the cabin,
// a longer return on the apron, short and dull reflections in the office.
const ROOMS = {
  aeroporto:  { open: [0.074, 0.075, 2700], inside: [0.014, 0.29, 4900], wall: [840, 0.46] },
  ponte:      { open: [0.048, 0.065, 4000], inside: [0.023, 0.23, 4100], wall: [1150, 0.55] },
  escritorio: { open: [0.052, 0.045, 1800], inside: [0.028, 0.19, 2350], wall: [680, 0.40] },
  oriente:    { open: [0.089, 0.11, 3300],  inside: [0.017, 0.26, 3700], wall: [970, 0.5] }
};

export function createSpace(ctx, master, reverb) {
  const direct = ctx.createGain();
  direct.connect(master);
  // Crossfade fixed taps instead of moving a delay head (which bends pitch).
  function tap() {
    const delay = ctx.createDelay(0.1), lp = ctx.createBiquadFilter(), level = ctx.createGain();
    level.gain.setValueAtTime(0, ctx.currentTime);
    direct.connect(delay); delay.connect(lp); lp.connect(level); level.connect(master);
    return { delay, lp, level };
  }
  const open = tap(), inside = tap();
  const outside = ctx.createBiquadFilter(), bed = ctx.createGain(), wet = ctx.createGain();
  outside.frequency.setValueAtTime(18000, ctx.currentTime);
  bed.gain.setValueAtTime(1, ctx.currentTime);
  wet.gain.value = 0.25;
  outside.connect(bed); bed.connect(master); bed.connect(wet); wet.connect(reverb);

  let map, room = ROOMS.ponte, enclosed = false, probeAt = -Infinity;
  let x = 0, y = 0, z = 0, cos = 1, sin = 0;
  let listener, world;
  function listen(pos, yaw, scene) {
    listener = pos; cos = Math.cos(yaw); sin = Math.sin(yaw);
    world = scene;
    if (!world) return;
    const id = world.mapId(), changed = id !== map, t = ctx.currentTime;
    const moved = (pos.x - x) ** 2 + (pos.y - y) ** 2 + (pos.z - z) ** 2;
    if (!changed && (moved < 0.04 || (t < probeAt && moved < 4))) return;
    x = pos.x; y = pos.y; z = pos.z; probeAt = t + 0.075;
    const covered = id === 'escritorio' || world.shotSpace(pos).indoor;
    if (!changed && covered === enclosed) return;
    map = id; room = ROOMS[id] || ROOMS.ponte; enclosed = covered;
    const adjust = (param, value) => {
      if (changed) param.setValueAtTime(value, t);
      else param.setTargetAtTime(value, t, 0.055);
    };
    for (const [node, [delay, level, cutoff], active] of [[open, room.open, !covered], [inside, room.inside, covered]]) {
      if (changed) { node.delay.delayTime.value = delay; node.lp.frequency.value = cutoff; }
      adjust(node.level.gain, active ? level : 0);
    }
    adjust(outside.frequency, covered ? 1050 : 18000);
    adjust(bed.gain, covered ? 0.4 : 1);
  }

  function probe(pos, lift = 0) {
    // A foot on a slab can start the ray in the floor. Keep the caller's vector intact.
    if (!world) return null;
    return world.shotSpace(lift ? { x: pos.x, y: pos.y + lift, z: pos.z } : pos, listener);
  }

  function place(pos, vol, rev, source) {
    const dx = pos.x - listener.x, dy = pos.y - listener.y, dz = pos.z - listener.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const pan = dist > 0.05 ? (dx * cos - dz * sin) / dist : 0;
    // The dot product with the camera's back vector changes continuously across
    // the sides. A rear source is darker, with a little more reflected sound.
    const rear = dist > 0.05 ? Math.max(0, (dx * sin + dz * cos) / dist) : 0;
    const [cut, through] = room.wall;
    const directHz = Math.max(700, 18000 / (1 + dist * 0.09));
    return {
      vol: vol * (source?.muffled ? through : 1) * (1 - 0.10 * rear) / (1 + Math.pow(dist / 10, 1.4)),
      cut: Math.max(700, Math.min(source?.muffled ? cut : directHz, directHz / (1 + 6 * rear * rear))),
      pan: pan * 0.8,
      rev: Math.min(0.9, rev + dist * 0.012 + rear * 0.14 + (source?.indoor ? 0.14 : 0))
    };
  }
  return { listen, probe, place, direct, outside };
}
