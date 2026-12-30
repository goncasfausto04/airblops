/**
 * One WebSocket connection.
 *
 * Every incoming frame goes through the same steps:
 *   1. rate limit (token bucket; excess frames are dropped silently)
 *   2. JSON parse
 *   3. control messages (join / leave) go to the server manager (rooms.js); a
 *      join must carry a valid session token (otherwise the socket is closed),
 *      the player's name is the account's username, and it joins an open game
 *      server or, with `create`, opens one
 *   4. game messages are rebuilt by sanitizeGameMessage(), stamped with the
 *      sender's id (and `state` with the account name, so nobody can pose as
 *      someone else), then relayed: a message with `to` (hits, zombies events
 *      for one player) to that player only, the rest to the other members
 *   5. the referee (referee.js) drops a `hit` that can't have happened and cuts one that is too strong
 *   6. a killfeed with `killerId` comes from a victim killed by another player: if the referee
 *      saw that player hit them just before, the kill and the death go to both accounts'
 *      records (stats.js); if not, the killfeed is relayed without the id, so it counts for
 *      nobody. Bots are not connections, so they never count.
 */
import { randomBytes } from 'node:crypto';
import {
  ERROR, MSG, PROTOCOL_VERSION, cleanServerSpec, isGameMessage, normalizeRoomCode, sanitizeGameMessage
} from '../../shared/protocol.js';
import { log } from './log.js';
import { TokenBucket } from './rate-limit.js';
import { accountKey } from './stats.js';

/** 8-character URL-safe id (matches protocol isPeerId). */
const newId = () => randomBytes(6).toString('base64url');

/**
 * Wire up a freshly upgraded socket. Returns the client record
 * (the server uses `alive` for heartbeats).
 */
export function handleConnection(socket, { rooms, config, sessions, referee, stats = null }) {
  const client = {
    id: newId(),
    name: 'Player',
    key: null,          // account key (lower-case username) once joined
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
    const session = sessions.verify(msg.token);
    if (!session) {
      fail(ERROR.BAD_SESSION, 'Your login has expired. Reload the page and log in again.');
      socket.close(4001, 'session');
      return;
    }
    const code = msg.room === undefined || msg.room === null ? null : normalizeRoomCode(msg.room);
    const create = msg.create && typeof msg.create === 'object';
    if (!code && !(create && (msg.room === undefined || msg.room === null))) { fail(ERROR.BAD_ROOM, 'That is not a server id.'); return; }
    client.name = session.username;
    client.key = accountKey(session.username);
    const err = code && rooms.has(code) ? rooms.join(client, code)
      : create ? rooms.create(client, cleanServerSpec(msg.create, client.name), code)
        : ERROR.NO_SERVER;
    if (err === ERROR.ROOM_FULL) fail(err, 'That server is full.');
    else if (err === ERROR.NO_SERVER) fail(err, 'That server has closed.');
    else if (err === ERROR.SERVER_FULL) fail(err, 'There are too many servers open right now. Try again later.');
    else log.info('join', { room: client.room.code, mode: client.room.mode, id: client.id, players: client.room.members.size });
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
    let clean = sanitizeGameMessage(msg);
    if (clean?.type === MSG.HIT) clean = referee.hit(client, clean);
    if (clean?.type === MSG.CAR && client.room.mode !== 'ffa') return;   // (the bomb car is a free-for-all reward)
    if (!clean) return;
    clean.from = client.id;
    if (clean.type === MSG.STATE) { clean.name = client.name; referee.state(client, clean); }
    if (clean.type === MSG.ZSTATE) referee.horde(client, clean);
    if (clean.type === MSG.KILLFEED && clean.killerId) {
      const killer = referee.kill(client, clean);
      if (killer) stats?.pvpKill(killer, client);
      else delete clean.killerId;
    }
    if (clean.to) rooms.sendTo(client.room, clean.to, clean);
    else rooms.broadcast(client.room, clean, client);
  }

  return client;
}
