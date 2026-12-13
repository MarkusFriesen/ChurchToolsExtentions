// Live sync: devices that have the same event open and switched on "Seite synchronisieren" follow each other's
// page turns. Each event is a room in this process's memory: the devices listen on a Server-Sent Events stream
// (GET /api/live/sync/[id]) and report their own page turns by POST, which the room passes on to the others.
// Being in memory, it needs the app to run as one instance (one container), as it does.

import type { LiveSyncMove, LiveSyncPosition, LiveSyncPresence } from '@/lib/liveTypes';
import { messages } from '@/i18n/messages';
import { renderText, type ServerText } from './http';

export type SyncEventName = 'move' | 'state' | 'presence';

interface SyncClient {
  id: string;
  userId: number;
  name: string;
  send: (event: SyncEventName, data: unknown) => void;
  /** Time of the last accepted page turn (rate limit). */
  lastMoveAt: number;
}

interface Room {
  clients: Map<string, SyncClient>;
  /** The group's current place, for devices that join later. */
  state: LiveSyncMove | null;
  /** Removes the room some time after the last device left. */
  expiry: ReturnType<typeof setTimeout> | null;
}

const MAX_ROOMS = 200;
const MAX_CLIENTS_PER_ROOM = 60;
/** An empty room (and its last place) is kept this long, so a device that reconnects lands at the same place. */
const EMPTY_ROOM_TTL_MS = 3 * 60 * 60 * 1000;
/** Page turns faster than this from one device are dropped. */
const MIN_MOVE_INTERVAL_MS = 80;

// kept on globalThis so the rooms survive module reloads in development
const store = globalThis as typeof globalThis & { __liveSyncRooms?: Map<number, Room> };
const rooms: Map<number, Room> = (store.__liveSyncRooms ??= new Map());

/** A rejected sync request; the route answers it as an HttpError with the same status and text. Its `message` is English. */
export class SyncError extends Error {
  constructor(
    readonly status: number,
    readonly text: ServerText,
  ) {
    super(renderText(text, messages.en.server));
  }
}

function presence(room: Room): LiveSyncPresence {
  return { clients: [...room.clients.values()].map((c) => ({ id: c.id, name: c.name })) };
}

function broadcast(room: Room, event: SyncEventName, data: unknown, except?: string): void {
  for (const client of room.clients.values()) {
    if (client.id === except) continue;
    try {
      client.send(event, data);
    } catch {
      // a closed stream; its own cleanup removes it
    }
  }
}

/** A device starts listening. Returns the function that removes it again. */
export function joinRoom(
  eventId: number,
  client: { id: string; userId: number; name: string; send: SyncClient['send'] },
): () => void {
  let room = rooms.get(eventId);
  if (!room) {
    if (rooms.size >= MAX_ROOMS) throw new SyncError(503, (m) => m.tooManyRooms);
    room = { clients: new Map(), state: null, expiry: null };
    rooms.set(eventId, room);
  }
  if (room.expiry) {
    clearTimeout(room.expiry);
    room.expiry = null;
  }
  const existing = room.clients.get(client.id);
  if (!existing && room.clients.size >= MAX_CLIENTS_PER_ROOM) throw new SyncError(503, (m) => m.tooManyDevices);

  const entry: SyncClient = { ...client, lastMoveAt: 0 };
  room.clients.set(client.id, entry);
  if (room.state) entry.send('state', room.state);
  broadcast(room, 'presence', presence(room));

  const joined = room;
  return () => {
    // a reconnect with the same id may already have replaced this entry
    if (joined.clients.get(client.id) !== entry) return;
    joined.clients.delete(client.id);
    broadcast(joined, 'presence', presence(joined));
    if (joined.clients.size === 0) {
      joined.expiry = setTimeout(() => {
        if (rooms.get(eventId) === joined && joined.clients.size === 0) rooms.delete(eventId);
      }, EMPTY_ROOM_TTL_MS);
      joined.expiry.unref?.();
    }
  };
}

/** A device turned the page: becomes the group's place and goes to all other devices. */
export function publishMove(eventId: number, clientId: string, userId: number, pos: LiveSyncPosition): void {
  const room = rooms.get(eventId);
  const client = room?.clients.get(clientId);
  // only a device that listens in this room, and only for its own user
  if (!room || !client || client.userId !== userId) throw new SyncError(409, (m) => m.notConnected);
  const now = Date.now();
  if (now - client.lastMoveAt < MIN_MOVE_INTERVAL_MS) return;
  client.lastMoveAt = now;
  const move: LiveSyncMove = { pos, by: client.name, from: clientId };
  room.state = move;
  broadcast(room, 'move', move, clientId);
}

const CLIENT_ID = /^[A-Za-z0-9-]{8,64}$/;

export function parseClientId(raw: unknown): string {
  if (typeof raw !== 'string' || !CLIENT_ID.test(raw)) throw new SyncError(400, (m) => m.invalidDeviceId);
  return raw;
}

function nonNegativeInt(value: unknown, max: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : null;
}

export function parsePosition(body: Record<string, unknown>): LiveSyncPosition {
  const position = nonNegativeInt(body.position, 1_000_000);
  const songId = nonNegativeInt(body.songId, Number.MAX_SAFE_INTEGER);
  const index = nonNegativeInt(body.index, 500);
  const block = nonNegativeInt(body.block, 2000);
  if (position === null || songId === null || index === null || block === null) {
    throw new SyncError(400, (m) => m.invalidPosition);
  }
  return { position, songId, index, block };
}
