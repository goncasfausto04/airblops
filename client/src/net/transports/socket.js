/**
 * The WebSocket to the Airblops server (server/ in this repo).
 *
 * The server owns presence (welcome / peer-join / peer-leave) and relays game
 * messages. join({ room }) enters an open game server, join({ create: spec })
 * opens a new one. The welcome names the server's id and settings; from then
 * on a dropped connection reconnects with exponential backoff (1 s, 2 s, 4 s ...
 * 30 s) and re-joins the same id, carrying the spec, so that the server comes
 * back if everyone dropped out meanwhile. Fatal server errors (server full or
 * closed, version mismatch, expired login, ...) stop the retries. The login
 * session token is sent with every join; the server takes the player's name from it.
 *
 * Interface (used by net/net.js)
 *   join({ room } | { create: spec }, token), leave(), send(msg), selfId()
 * Reports through the handlers given at creation:
 *   onStatus(state, detail, code)   'idle' | 'connecting' | 'reconnecting' | 'online' | 'error'
 *   onServer(info)                  SERVER_INFO from the welcome
 *   onPeerJoin(id, name), onPeerLeave(id), onReset(), onMessage(from, msg)
 */
import { ERROR, MSG, PROTOCOL_VERSION, WS_PATH, isGameMessage, sanitizeGameMessage } from '@shared/protocol.js';

const FATAL = new Set([ERROR.BAD_VERSION, ERROR.BAD_ROOM, ERROR.NO_SERVER, ERROR.ROOM_FULL, ERROR.SERVER_FULL, ERROR.BAD_SESSION]);
const MAX_BACKOFF_MS = 30_000;

export function createSocketTransport(baseUrl, handlers) {
  let ws = null;
  let room = null, spec = null, token = '', active = false;
  let selfId = null;
  let attempt = 0, retryTimer = 0;

  function connect() {
    handlers.onStatus(attempt ? 'reconnecting' : 'connecting');
    const socket = new WebSocket(baseUrl + WS_PATH);
    ws = socket;
    socket.onopen = () => socket.send(JSON.stringify({
      type: MSG.JOIN, v: PROTOCOL_VERSION, token, ...(room ? { room } : {}), ...(spec ? { create: spec } : {})
    }));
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
      if (active) scheduleReconnect();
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
        room = msg.room;
        if (msg.server) {
          const { name, mode, map, players, skill } = msg.server;
          spec = { name, mode, map, players, skill };
          handlers.onServer(msg.server);
        }
        handlers.onStatus('online');
        (msg.peers || []).forEach((p) => handlers.onPeerJoin(p.id, p.name));
        break;
      case MSG.PEER_JOIN: handlers.onPeerJoin(msg.id, msg.name); break;
      case MSG.PEER_LEAVE: handlers.onPeerLeave(msg.id); break;
      case MSG.ERROR:
        if (FATAL.has(msg.code)) {
          // Detach first so the close event does not trigger a reconnect or overwrite the status
          const socket = ws;
          room = null; spec = null; active = false; ws = null; selfId = null;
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

    join(target, sessionToken = '') {
      this.leave();
      room = target.room || null; spec = target.create || null; token = sessionToken; attempt = 0; active = true;
      connect();
    },

    leave() {
      clearTimeout(retryTimer);
      const socket = ws;
      room = null; spec = null; active = false;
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
