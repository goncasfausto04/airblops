/**
 * Online transport: a WebSocket to the Airblops server (server/ in this repo).
 *
 * The server owns presence (welcome / peer-join / peer-leave) and relays game
 * messages. If the connection drops while in a room, the transport reconnects
 * with exponential backoff (1 s, 2 s, 4 s ... 30 s) and re-joins the same room.
 * Fatal server errors (room full, version mismatch, wrong password, ...) stop
 * the retries. The game password is sent with every join, including re-joins.
 *
 * Interface shared with transports/local.js — see net/net.js.
 */
import { ERROR, MSG, PROTOCOL_VERSION, WS_PATH, isGameMessage, sanitizeGameMessage } from '@shared/protocol.js';

const FATAL = new Set([
  ERROR.BAD_VERSION, ERROR.BAD_ROOM, ERROR.ROOM_FULL, ERROR.SERVER_FULL, ERROR.BAD_PASSWORD, ERROR.TOO_MANY_ATTEMPTS
]);
const MAX_BACKOFF_MS = 30_000;

export function createSocketTransport(baseUrl, handlers) {
  let ws = null;
  let room = null, name = '', password = '';
  let selfId = null;
  let attempt = 0, retryTimer = 0;

  function connect() {
    handlers.onStatus(attempt ? 'reconnecting' : 'connecting');
    const socket = new WebSocket(baseUrl + WS_PATH);
    ws = socket;
    socket.onopen = () => socket.send(JSON.stringify({ type: MSG.JOIN, v: PROTOCOL_VERSION, room, name, password }));
    socket.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg && typeof msg === 'object') receive(msg);
    };
    socket.onclose = () => {
      if (ws !== socket) return;          // an older socket we replaced
      ws = null;
      selfId = null;
      handlers.onReset();
      if (room) scheduleReconnect();
      else handlers.onStatus('idle');
    };
    socket.onerror = () => { /* onclose follows and handles it */ };
  }

  function scheduleReconnect() {
    const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt);
    attempt++;
    handlers.onStatus('reconnecting', `Retrying in ${Math.round(delay / 1000)} s`);
    retryTimer = setTimeout(connect, delay);
  }

  function receive(msg) {
    switch (msg.type) {
      case MSG.WELCOME:
        selfId = msg.id;
        attempt = 0;
        handlers.onStatus('online');
        (msg.peers || []).forEach((p) => handlers.onPeerJoin(p.id, p.name));
        break;
      case MSG.PEER_JOIN: handlers.onPeerJoin(msg.id, msg.name); break;
      case MSG.PEER_LEAVE: handlers.onPeerLeave(msg.id); break;
      case MSG.ERROR:
        if (FATAL.has(msg.code)) {
          // Detach first so the close event does not trigger a reconnect or overwrite the status
          const socket = ws;
          room = null; ws = null; selfId = null;
          clearTimeout(retryTimer);
          socket?.close();
          handlers.onReset();
          handlers.onStatus('error', msg.message, msg.code);
        }
        break;
      default:
        if (isGameMessage(msg.type) && typeof msg.from === 'string') {
          const clean = sanitizeGameMessage(msg);
          if (clean) handlers.onMessage(msg.from, clean);
        }
    }
  }

  return {
    kind: 'online',
    selfId: () => selfId,

    join(code, playerName, gamePassword = '') {
      this.leave();
      room = code; name = playerName; password = gamePassword; attempt = 0;
      connect();
    },

    leave() {
      clearTimeout(retryTimer);
      const socket = ws;
      room = null;
      ws = null;
      selfId = null;
      if (socket) {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: MSG.LEAVE }));
        socket.close();
        handlers.onReset();
      }
      handlers.onStatus('idle');
    },

    send(msg) {
      if (ws && ws.readyState === WebSocket.OPEN && selfId) ws.send(JSON.stringify(msg));
    }
  };
}
