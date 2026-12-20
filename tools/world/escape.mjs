/**
 * Tries to get out of the A350's flight deck through its walls: thousands of random visits (walking,
 * sprinting, crouching, crawling, jumping) with the game's own movement resolver, at 60 and 30 frames a second.
 * Fails (exit 1) if a body ends up outside the hull or ahead of the pilots' seat backs, where it must
 * not go. Leaving by the cockpit door is fine.
 *
 *   node world/escape.mjs [visits]        default: 3000 at each frame rate
 */
import { openGame } from '../lib/game.mjs';

const visits = +(process.argv[2] || 3000);
const { browser, page, errors } = await openGame({ map: 'aeroporto', players: 1 });
const out = await page.evaluate((N) => {
  const { World, Config, S } = window.airblops, P = Config.PHYS, V = S.player.pos.constructor;
  const FLOOR = 4.15, DOOR = 23.9, SEATS = 25.0;   // (layout.js AC.floor, AC.cabin.cockpit, AC.cabin.seats)
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return [60, 30].map((fps) => {
    const dt = 1 / fps, where = {};
    let escaped = 0, farthest = 0;
    for (let n = 0; n < N; n++) {
      const p = new V(DOOR + 0.4, FLOOR, (rnd() - 0.5) * 0.6);
      let vy = 0, grounded = true, a = 0, h = P.standHeight, speed = P.walkSpeed;
      for (let i = 0; i < 15 * fps; i++) {
        if (i % Math.round(fps / 3) === 0) {
          a = rnd() < 0.5 ? rnd() * Math.PI * 2 : (rnd() - 0.5) * 2.4;
          speed = P.walkSpeed * (rnd() < 0.4 ? P.sprintMult : 1);
          if (grounded) {
            const stance = rnd();
            const next = stance < 0.2 ? P.proneHeight : stance < 0.5 ? P.crouchHeight : P.standHeight;
            if (next <= h || World.canRise(p, P.playerRadius, next)) h = next;
            if (h === P.proneHeight) speed = P.walkSpeed * P.crawlMult;
          }
        }
        const was = p.clone();
        p.x += Math.cos(a) * speed * dt; p.z += Math.sin(a) * speed * dt;
        if (grounded && h !== P.proneHeight && rnd() < 0.2 && World.canRise(p, P.playerRadius, P.standHeight)) { h = P.standHeight; vy = P.jumpSpeed; }
        vy -= P.gravity * dt; p.y += vy * dt;
        const r = World.resolveMovement(p, P.playerRadius, h, vy);
        vy = r.velY; grounded = r.grounded;
        if (p.x < DOOR - 0.4 && Math.abs(p.z) < 1) break;   // back into the cabin
        farthest = Math.max(farthest, p.x);
        if (p.x > SEATS || Math.abs(p.z) > 2.8 || p.y < FLOOR - 0.1 || p.y > FLOOR + 2) {
          escaped++;
          const k = [was, p].map((q) => [q.x, q.y, q.z].map((v) => v.toFixed(1)).join(' ')).join(' -> ');
          where[k] = (where[k] || 0) + 1;
          break;
        }
      }
    }
    return { fps, visits: N, escaped, farthest: +farthest.toFixed(2), where: Object.entries(where).sort((x, y) => y[1] - x[1]).slice(0, 5) };
  });
}, visits);
console.log(JSON.stringify(out, null, 1), errors.length ? { errors: errors.slice(0, 5) } : 'no page errors');
await browser.close();
process.exit(out.some((r) => r.escaped) || errors.length ? 1 : 0);
