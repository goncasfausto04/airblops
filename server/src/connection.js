/**
 * One WebSocket connection.
 *
 * Every incoming frame goes through the same steps:
 *   1. rate limit (token bucket; excess frames are dropped silently)
 *   2. JSON parse
 *   3. control messages (join / leave) go to the room manager; a join must
 *      carry the game password (a wrong one closes the socket)
 *   4. game messages are rebuilt by sanitizeGameMessage(), stamped with the
 *      sender's id, then relayed: `hit` to its target only, the rest to the
 *      other members of the room
 */
import { randomBytes } from 'node:crypto';
import {
  ERROR, MSG, PROTOCOL_VERSION, cleanName, isGameMessage, normalizeRoomCode, sanitizeGameMessage
} from '../../shared/protocol.js';
import { log } from './log.js';
import { TokenBucket } from './rate-limit.js';

/** 8-character URL-safe id (matches protocol isPeerId). */
const newId = () => randomBytes(6).toString('base64url');

/**
 * Wire up a freshly upgraded socket. Returns the client record
 * (the server uses `alive` for heartbeats).
 */
export function handleConnection(socket, { rooms, config, auth, address }) {
  const client = {
    id: newId(),
    name: 'Player',
    room: null,
    alive: true,
    bucket: new TokenBucket(config.rate),
    sendRaw(data) { if (socket.readyState === socket.OPEN) socket.send(data); },
    send(msg) { this.sendRaw(JSON.stringify(msg)); }
  };
  const fail = (code, message) => client.send({ type: MSG.ERROR, code, message });

  // Idle sockets that never join a room are closed.
  const joinTimer = setTimeout(() => { if (!client.room) socket.close(4000, 'join timeout'); }, config.joinTimeoutMs);

  socket.on('pong', () => { client.alive = true; });

  socket.on('message', (data, isBinary) => {
    if (isBinary || !client.bucket.take()) return;
    let msg;
    try { msg = JSON.parse(data.toString('utf8')); } catch { fail(ERROR.BAD_MESSAGE, 'Messages must be JSON.'); return; }
    if (!msg || typeof msg !== 'object') { fail(ERROR.BAD_MESSAGE, 'Messages must be JSON objects.'); return; }

    if (msg.type === MSG.JOIN) onJoin(msg);
    else if (msg.type === MSG.LEAVE) onLeave();
    else onGame(msg);
  });

  socket.on('close', () => {
    clearTimeout(joinTimer);
    onLeave();
  });

  socket.on('error', (err) => log.warn('socket-error', { id: client.id, message: err.message }));

  function onJoin(msg) {
    if (msg.v !== PROTOCOL_VERSION) {
      fail(ERROR.BAD_VERSION, `Game and server versions differ (server v${PROTOCOL_VERSION}). Reload the page.`);
      return;
    }
    const access = auth.check(msg.password, address);
    if (access !== 'ok') {
      log.warn('join-refused', { address, blocked: access === 'blocked' });
      if (access === 'blocked') fail(ERROR.TOO_MANY_ATTEMPTS, 'Too many wrong passwords. Try again in a few minutes.');
      else fail(ERROR.BAD_PASSWORD, 'Wrong game password. Reload the page and enter the current one.');
      socket.close(4001, 'password');
      return;
    }
    const code = normalizeRoomCode(msg.room);
    if (!code) { fail(ERROR.BAD_ROOM, 'Room codes have 4 letters or digits.'); return; }
    client.name = cleanName(msg.name);
    const err = rooms.join(client, code);
    if (err === ERROR.ROOM_FULL) fail(err, `Room ${code} is full.`);
    else if (err === ERROR.SERVER_FULL) fail(err, 'The server has too many open rooms. Try again later.');
    else log.info('join', { room: code, id: client.id, players: client.room.members.size });
  }

  function onLeave() {
    if (!client.room) return;
    const code = client.room.code;
    rooms.leave(client);
    log.info('leave', { room: code, id: client.id });
  }

  function onGame(msg) {
    if (!isGameMessage(msg.type)) { fail(ERROR.BAD_MESSAGE, 'Unknown message type.'); return; }
    if (!client.room) { fail(ERROR.NOT_IN_ROOM, 'Join a room first.'); return; }
    const clean = sanitizeGameMessage(msg);
    if (!clean) return;
    clean.from = client.id;
    if (clean.type === MSG.HIT) rooms.sendTo(client.room, clean.to, clean);
    else rooms.broadcast(client.room, clean, client);
  }

  return client;
}
