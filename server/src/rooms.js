/**
 * Rooms: groups of up to `maxPlayersPerRoom` connections that relay game
 * messages to each other. A room exists while it has at least one member and
 * is identified by its 4-character code.
 *
 * Members are the client records created in connection.js:
 *   { id, name, room, send(obj), sendRaw(string) }
 */
import { ERROR, MSG } from '../../shared/protocol.js';

export class Rooms {
  constructor({ maxRooms, maxPlayersPerRoom }) {
    this.maxRooms = maxRooms;
    this.maxPlayersPerRoom = maxPlayersPerRoom;
    /** @type {Map<string, { code: string, members: Map<string, object> }>} */
    this.rooms = new Map();
  }

  /**
   * Put `client` in room `code` (creating it if needed), send it the welcome
   * message with the current members, and announce it to them.
   * Returns null on success, otherwise an ERROR code.
   */
  join(client, code) {
    if (client.room) this.leave(client);
    let room = this.rooms.get(code);
    if (!room) {
      if (this.rooms.size >= this.maxRooms) return ERROR.SERVER_FULL;
      room = { code, members: new Map() };
      this.rooms.set(code, room);
    }
    if (room.members.size >= this.maxPlayersPerRoom) return ERROR.ROOM_FULL;

    const peers = [...room.members.values()].map((m) => ({ id: m.id, name: m.name }));
    room.members.set(client.id, client);
    client.room = room;
    client.send({ type: MSG.WELCOME, id: client.id, room: code, peers });
    this.broadcast(room, { type: MSG.PEER_JOIN, id: client.id, name: client.name }, client);
    return null;
  }

  /** Remove `client` from its room (if any), announce it, and drop the room once empty. */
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

  stats() {
    let players = 0;
    for (const room of this.rooms.values()) players += room.members.size;
    return { rooms: this.rooms.size, players };
  }
}
