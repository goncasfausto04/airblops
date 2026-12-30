/**
 * Game servers ("rooms"): groups of up to `maxPlayersPerRoom` connections that
 * relay game messages to each other. A player opens one with a name, a mode
 * ('ffa' | 'gg' | 'zm' | 'ar') and the free-for-all bot settings; it shows in the server
 * browser (list()) and closes once its last player leaves. Its id is a
 * 4-character code. An arena 1v1 server ('ar') holds two people, whatever the limit.
 *
 * Members are the client records created in connection.js:
 *   { id, name, key (the account), room, send(obj), sendRaw(string) }
 *
 * API
 *   has(code), create(client, spec, wantedCode?), join(client, code) -> null | ERROR code
 *   leave(client), broadcast(room, msg, except?), sendTo(room, id, msg)
 *   info(room) -> SERVER_INFO, list() -> [SERVER_INFO], stats() -> { rooms, players }
 */
import { ARENA_PLAYERS, ERROR, MSG, randomRoomCode } from '../../shared/protocol.js';

export class Rooms {
  constructor({ maxRooms, maxPlayersPerRoom }) {
    this.maxRooms = maxRooms;
    this.maxPlayersPerRoom = maxPlayersPerRoom;
    /** @type {Map<string, { code, name, mode, players, skill, owner, createdAt, members: Map<string, object> }>} */
    this.rooms = new Map();
  }

  /** How many people fit on this server. */
  capacity(room) { return room.mode === 'ar' ? Math.min(ARENA_PLAYERS, this.maxPlayersPerRoom) : this.maxPlayersPerRoom; }

  has(code) { return this.rooms.has(code); }

  /**
   * Open a server with a cleaned spec (protocol cleanServerSpec) and put `client` in it.
   * `wantedCode` is kept as the id when it is free (a reconnect bringing its server back).
   * Returns null on success, otherwise an ERROR code.
   */
  create(client, spec, wantedCode = null) {
    if (client.room) this.leave(client);
    if (this.rooms.size >= this.maxRooms) return ERROR.SERVER_FULL;
    let code = wantedCode && !this.rooms.has(wantedCode) ? wantedCode : null;
    while (!code) {
      const c = randomRoomCode();
      if (!this.rooms.has(c)) code = c;
    }
    this.rooms.set(code, { code, ...spec, owner: client.name, createdAt: Date.now(), members: new Map() });
    return this.join(client, code);
  }

  /**
   * Put `client` in server `code`, send it the welcome message with the server and
   * its current members, and announce it to them. Returns null on success, otherwise an ERROR code.
   */
  join(client, code) {
    const room = this.rooms.get(code);
    if (!room) return ERROR.NO_SERVER;
    if (client.room === room) return null;
    if (room.members.size >= this.capacity(room)) {
      // Full, but one of them may be this account's own dead connection (the heartbeat needs up to 30 s to notice):
      // a player coming back after a drop takes their old place
      const old = [...room.members.values()].find((m) => m.key && m.key === client.key);
      if (!old) return ERROR.ROOM_FULL;
      old.send({ type: MSG.ERROR, code: ERROR.ROOM_FULL, message: 'You joined this server from somewhere else.' });
      this.leave(old);
    }
    if (client.room) this.leave(client);

    const peers = [...room.members.values()].map((m) => ({ id: m.id, name: m.name }));
    room.members.set(client.id, client);
    client.room = room;
    client.send({ type: MSG.WELCOME, id: client.id, room: code, server: this.info(room), peers });
    this.broadcast(room, { type: MSG.PEER_JOIN, id: client.id, name: client.name }, client);
    return null;
  }

  /** Remove `client` from its server (if any), announce it, and close the server once empty. */
  leave(client) {
    const room = client.room;
    if (!room) return;
    room.members.delete(client.id);
    client.room = null;
    if (room.members.size === 0) this.rooms.delete(room.code);
    else this.broadcast(room, { type: MSG.PEER_LEAVE, id: client.id });
  }

  /** Send `msg` to every member of `room` except `except` (serialised once). */
  broadcast(room, msg, except = null) {
    const data = JSON.stringify(msg);
    for (const member of room.members.values()) if (member !== except) member.sendRaw(data);
  }

  /** Send `msg` to one member of `room`. Returns false if that id is not in the room. */
  sendTo(room, id, msg) {
    const member = room.members.get(id);
    if (!member) return false;
    member.send(msg);
    return true;
  }

  /** What the server browser shows about one server. */
  info(room) {
    return {
      id: room.code, name: room.name, mode: room.mode, map: room.map, players: room.players, skill: room.skill,
      owner: room.owner, count: room.members.size, max: this.capacity(room)
    };
  }

  /** Every open server, the busiest first, then the newest. */
  list() {
    return [...this.rooms.values()]
      .sort((a, b) => b.members.size - a.members.size || b.createdAt - a.createdAt)
      .map((room) => this.info(room));
  }

  stats() {
    let players = 0;
    for (const room of this.rooms.values()) players += room.members.size;
    return { rooms: this.rooms.size, players };
  }
}
