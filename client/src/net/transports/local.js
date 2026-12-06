/**
 * Local transport: rooms between tabs of the same browser, no server needed.
 * Used when VITE_SERVER_URL is not set (and as a quick way to test multiplayer).
 *
 * Built on BroadcastChannel. Since there is no server, presence is handled
 * by the tabs themselves with three local-only control messages:
 *   hello  sent on join; everyone in the room answers with a ping
 *   ping   "I'm here" heartbeat every 2 s; members silent for 6 s are dropped
 *   bye    sent on leave and when the tab closes
 * Game messages are validated with the same sanitizeGameMessage() as online.
 *
 * Interface shared with transports/socket.js — see net/net.js.
 */
import { isGameMessage, sanitizeGameMessage } from '@shared/protocol.js';

const CHANNEL = 'airblops-local-v5';   // follows PROTOCOL_VERSION: tabs of different builds don't mix
const PING_MS = 2000, TIMEOUT_MS = 6000;

export function createLocalTransport(handlers) {
  const selfId = 'L' + Math.random().toString(36).slice(2, 10);
  let channel = null;
  try { channel = new BroadcastChannel(CHANNEL); } catch { channel = null; }

  let room = null, name = '';
  let pingTimer = 0;
  const members = new Map();     // id -> last time heard from (ms)

  const post = (pkt) => { if (channel && room) channel.postMessage({ ...pkt, room, from: selfId }); };

  function seen(id, peerName) {
    if (!members.has(id)) handlers.onPeerJoin(id, peerName || 'Player');
    members.set(id, performance.now());
  }

  function drop(id) {
    if (members.delete(id)) handlers.onPeerLeave(id);
  }

  function receive(pkt) {
    if (!pkt || !room || pkt.room !== room || pkt.from === selfId || typeof pkt.from !== 'string') return;
    if (pkt.to && pkt.to !== selfId) return;
    if (pkt.type === 'bye') { drop(pkt.from); return; }
    seen(pkt.from, pkt.name);
    if (pkt.type === 'hello') post({ type: 'ping', name });
    else if (isGameMessage(pkt.type)) {
      const clean = sanitizeGameMessage(pkt);
      if (clean) handlers.onMessage(pkt.from, clean);
    }
  }

  function tick() {
    post({ type: 'ping', name });
    const now = performance.now();
    members.forEach((t, id) => { if (now - t > TIMEOUT_MS) drop(id); });
  }

  if (channel) channel.onmessage = (ev) => receive(ev.data);
  addEventListener('pagehide', () => post({ type: 'bye' }));

  return {
    kind: 'local',
    selfId: () => selfId,

    join(code, playerName) {
      this.leave();
      if (!channel) { handlers.onStatus('error', 'This browser cannot open local rooms.'); return; }
      room = code; name = playerName;
      post({ type: 'hello', name });
      pingTimer = setInterval(tick, PING_MS);
      handlers.onStatus('online');
    },

    leave() {
      if (!room) return;
      post({ type: 'bye' });
      clearInterval(pingTimer);
      room = null;
      [...members.keys()].forEach(drop);
      handlers.onReset();
      handlers.onStatus('idle');
    },

    send(msg) { post(msg); }
  };
}
