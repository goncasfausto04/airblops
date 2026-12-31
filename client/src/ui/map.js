/**
 * Map drawing: the rotating in-match minimap and the menu preview.
 */
import { U } from '../core/utils.js';
import { Effects } from '../effects/effects.js';
import { World } from '../world/index.js';
import { el } from './dom.js';

let mapCtx = null, lastMinimap = 0;

/** Grab the minimap canvas context (call once after initDom). */
export function initMap() { mapCtx = el.minimap.getContext('2d'); }

/** Draw the collider footprints in world units on an already-transformed canvas. */
function drawShapes(ctx, b = World.bounds, footprints = World.footprints) {
  ctx.fillStyle = 'rgba(148,163,184,0.12)';
  ctx.fillRect(b.minX, b.minZ, b.maxX - b.minX, b.maxZ - b.minZ);
  footprints.forEach((f) => {
    ctx.fillStyle = f.h > 2.5 ? 'rgba(120,132,148,0.9)' : f.h > 1.4 ? 'rgba(160,170,184,0.75)' : 'rgba(205,212,222,0.5)';
    ctx.save(); ctx.translate(f.cx, f.cz); ctx.rotate(-f.rotY);
    ctx.fillRect(-f.hx, -f.hz, f.hx * 2, f.hz * 2);
    ctx.restore();
  });
}

/**
 * The menu's map card: a top-down plan of map `id` with its labels. A map that isn't built yet leaves the card empty (its
 * picture shows there) and returns false.
 */
export function drawMapPreview(id = World.mapId()) {
  const c = el['map-preview'], ctx = c.getContext('2d');
  if (!World.stands(id)) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); return false; }
  const info = World.mapInfo(id);
  const b = info.bounds, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const scale = Math.min(c.width / (b.maxX - b.minX + 6), c.height / (b.maxZ - b.minZ + 6));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0a0c0f'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.setTransform(scale, 0, 0, scale, c.width / 2 - cx * scale, c.height / 2 - cz * scale);
  drawShapes(ctx, b, info.footprints);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(236,238,240,0.85)';
  info.map.LABELS.forEach((l) => ctx.fillText(l.text, c.width / 2 + (l.x - cx) * scale, c.height / 2 + (l.z - cz) * scale + 4));
  return true;
}

/**
 * Rotating minimap: the player is at the centre facing up. Enemies show while firing (unless suppressed) or under AWACS.
 * `extra` adds dots [{ x, z, color, r }] (zombies mode: the horde, power-ups, the crate).
 */
export function minimap(player, game, bots, peers, uav, extra = null) {
  const now = U.now();
  if (now - lastMinimap < 0.05) return;
  lastMinimap = now;
  const ctx = mapCtx, W = 168, cx = W / 2, cy = W / 2, S = World.map()?.MINIMAP || 2.3;   // pixels per metre
  const cs = Math.cos(player.yaw), sn = Math.sin(player.yaw);
  const a = S * cs, b = S * sn, c = -S * sn, d = S * cs;   // world (x, z) -> screen
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, W);
  ctx.setTransform(a, b, c, d, cx - (a * player.pos.x + c * player.pos.z), cy - (b * player.pos.x + d * player.pos.z));
  drawShapes(ctx);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const dot = (x, z, color, r = 3) => {
    const dx = x - player.pos.x, dz = z - player.pos.z;
    const sx = cx + a * dx + c * dz, sy = cy + b * dx + d * dz;
    if (sx < 3 || sy < 3 || sx > W - 3 || sy > W - 3) return;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  };
  bots.forEach((bot) => {
    if (bot.dead) return;
    if (uav || now - (bot.lastFireT || -9) < 1.2) dot(bot.pos.x, bot.pos.z, '#f26464');
  });
  // Other players: teammates in zombies; enemies in free-for-all, so they show like the bots do
  peers.forEach((p) => {
    if (p.dead || !p.group.visible) return;
    if (game.mode === 'ZM') dot(p.pos.x, p.pos.z, '#3fb27f', 3.4);
    else if (uav || now - (p.lastFireT || -9) < 1.2) dot(p.pos.x, p.pos.z, '#f26464', 3.4);
  });
  if (extra) extra.forEach((e) => dot(e.x, e.z, e.color, e.r));
  Effects.grenades.forEach((g) => dot(g.mesh.position.x, g.mesh.position.z, g.kind === 'sticky' ? '#ff5a3c' : g.kind === 'flash' ? '#eef3f7' : '#f0a020', 2.2));
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 32, cy - 64); ctx.lineTo(cx + 32, cy - 64); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx - 4.5, cy + 4.5); ctx.lineTo(cx + 4.5, cy + 4.5); ctx.closePath(); ctx.fill();
}
