// Live sync: devices that have the same event open and switched on "Seite synchronisieren" follow each other's
// page turns. Each event is a room in this process's memory: the devices listen on a Server-Sent Events stream
// (GET /api/live/sync/[id]) and report their own page turns and what they see by POST, which the room
// passes on to the others. Devices in the same network also connect to each other directly and then hear of a page turn
// before it gets here (src/lib/client/liveSync/directPeers.ts); the room passes on what they need to connect.
// Being in memory, it needs the app to run as one instance (one container), as it does.

import { randomUUID } from 'node:crypto';
import {
  MAX_SEQ_STEP,
  type LiveSyncMove, type LiveSyncPosition, type LiveSyncPresence, type LiveSyncSignal, type LiveSyncView,
  type LiveSyncViewChange,
} from '@/lib/liveTypes';
import type { LiveCue, StreamedCue } from '@/lib/pageCue';
import { messages } from '@/i18n/messages';
import { CueRoom } from './cueRoom';
import { renderText, type ServerText } from './http';

export type SyncEventName = 'hello' | 'move' | 'state' | 'presence' | 'view' | 'signal' | 'cue' | 'ping';

interface SyncClient {
  id: string;
  userId: number;
  name: string;
  send: (event: SyncEventName, data: unknown) => void;
  /** Time of the last accepted page turn (rate limit). */
  lastMoveAt: number;
  /** What the device sees, once it has reported it. */
  view?: LiveSyncView;
  /** It can connect to other devices directly. */
  direct: boolean;
}

interface Room {
  clients: Map<string, SyncClient>;
  /** The group's current place, for devices that join later. */
  state: LiveSyncMove | null;
  /** Highest number of a page turn that a device has mentioned (LiveSyncMove.seq). */
  seq: number;
  /** Where the click track is, or that it has stopped, for devices that join later or again. */
  click: CueRoom;
  /** Removes the room some time after the last device left. */
  expiry: ReturnType<typeof setTimeout> | null;
}

const MAX_ROOMS = 200;
const MAX_CLIENTS_PER_ROOM = 60;
/** An empty room (and its last place) is kept this long, so a device that reconnects lands at the same place. */
const EMPTY_ROOM_TTL_MS = 3 * 60 * 60 * 1000;
/** Page turns faster than this from one device are turned away; the device sends the last one again. */
const MIN_MOVE_INTERVAL_MS = 80;

// kept on globalThis so the rooms survive module reloads in development
const store = globalThis as typeof globalThis & { __liveSyncRooms?: Map<number, Room>; __liveSyncBoot?: string };
const rooms: Map<number, Room> = (store.__liveSyncRooms ??= new Map());
/** Names this process: after a restart its steady clock (performance.now) starts again. */
const bootId = (store.__liveSyncBoot ??= randomUUID());

/**
 * A rejected sync request; the route answers it as an HttpError with the same status and text. Its `message` is
 * English.
 */
export class SyncError extends Error {
  constructor(
    readonly status: number,
    readonly text: ServerText,
  ) {
    super(renderText(text, messages.en.server));
  }
}

function presence(room: Room): LiveSyncPresence {
  return {
    clients: [...room.clients.values()].map((c) => ({ id: c.id, name: c.name, view: c.view, direct: c.direct })),
    seq: room.seq,
  };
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

function openRoom(eventId: number): Room {
  const room: Room = {
    clients: new Map(), state: null, seq: 0, expiry: null, click: new CueRoom((cue) => broadcast(room, 'cue', cue)),
  };
  rooms.set(eventId, room);
  return room;
}

/** A device starts listening. Returns the function that removes it again. */
export function joinRoom(
  eventId: number,
  client: { id: string; userId: number; name: string; direct: boolean; seq: number; send: SyncClient['send'] },
): () => void {
  let room = rooms.get(eventId);
  const existing = room?.clients.get(client.id);
  // the others in the room know the id: only the device's own user may connect again with it
  if (existing && existing.userId !== client.userId) throw new SyncError(403, (m) => m.invalidDeviceId);
  if (!room) {
    if (rooms.size >= MAX_ROOMS) throw new SyncError(503, (m) => m.tooManyRooms);
    room = openRoom(eventId);
  }
  if (room.expiry) {
    clearTimeout(room.expiry);
    room.expiry = null;
  }
  if (!existing && room.clients.size >= MAX_CLIENTS_PER_ROOM) throw new SyncError(503, (m) => m.tooManyDevices);

  const { seq, ...device } = client;
  const entry: SyncClient = { ...device, lastMoveAt: 0 };
  // after a restart of the app the room starts at 0, but the devices do not
  room.seq = Math.max(room.seq, Math.min(seq, room.seq + MAX_SEQ_STEP));
  room.clients.set(client.id, entry);
  // before anything with a time in it
  entry.send('hello', bootId);
  if (room.state) entry.send('state', room.state);
  broadcast(room, 'presence', presence(room));
  const cue = room.click.replay();
  if (cue) entry.send('cue', cue);

  const joined = room;
  return () => {
    // a reconnect with the same id may already have replaced this entry
    if (joined.clients.get(client.id) !== entry) return;
    joined.clients.delete(client.id);
    broadcast(joined, 'presence', presence(joined));
    if (joined.clients.size === 0) {
      expireLater(eventId, joined);
    }
  };
}

/** Removes an empty room after a while. */
function expireLater(eventId: number, room: Room): void {
  room.expiry = setTimeout(() => {
    if (rooms.get(eventId) === room && room.clients.size === 0) rooms.delete(eventId);
  }, EMPTY_ROOM_TTL_MS);
  room.expiry.unref?.();
}

/** The room and the entry of a device: only one that listens in this room, and only for its own user. */
function member(eventId: number, clientId: string, userId: number): { room: Room; client: SyncClient } {
  const room = rooms.get(eventId);
  const client = room?.clients.get(clientId);
  if (!room || !client || client.userId !== userId) throw new SyncError(409, (m) => m.notConnected);
  return { room, client };
}

/**
 * A device turned the page: becomes the group's place and goes to all other devices, with what the device sees there.
 * `seq` is the number of the page turn; one that is not newer than the group's place (it came late) is ignored, and one
 * that is too far ahead is refused. Older app versions send none and are always the newest.
 */
export function publishMove(
  eventId: number, clientId: string, userId: number, pos: LiveSyncPosition, view?: LiveSyncView, seq?: number,
): void {
  const { room, client } = member(eventId, clientId, userId);
  if (seq !== undefined && seq > room.seq + MAX_SEQ_STEP) throw new SyncError(400, (m) => m.invalidPosition);
  const before = room.state;
  if (seq !== undefined && before) {
    const at = before.seq ?? 0;
    if (seq === at && before.from === clientId) {
      // sent again: what the device sees may have changed since
      if (view) publishView(eventId, clientId, userId, view);
      return;
    }
    if (seq < at || (seq === at && clientId < before.from)) return;
  }
  const now = Date.now();
  if (now - client.lastMoveAt < MIN_MOVE_INTERVAL_MS) {
    if (seq === undefined) return;
    throw new SyncError(429, (m) => m.tooFast);
  }
  client.lastMoveAt = now;
  if (view) client.view = view;
  room.seq = Math.max(room.seq, seq ?? room.seq + 1);
  const move: LiveSyncMove = { pos, by: client.name, from: clientId, seq: seq ?? room.seq };
  room.state = move;
  broadcast(room, 'move', { ...move, view } satisfies LiveSyncMove, clientId);
}

/** What a device sees changed (it followed a page turn, was rotated, has another text size …). */
export function publishView(eventId: number, clientId: string, userId: number, view: LiveSyncView): void {
  const { room, client } = member(eventId, clientId, userId);
  client.view = view;
  broadcast(room, 'view', { id: clientId, view } satisfies LiveSyncViewChange, clientId);
}

/**
 * A cue of the click track, sent by the person `sender`, goes to all devices of the event, and to the ones that connect
 * while it is current. False if it does not count, as somebody else leads or it comes too fast (admitCue). Without a
 * room (no device had the event open lately) nothing happens, unless `keep` is set: then the cue is remembered for the
 * first device that connects. The offline hub sets it for its prepared events, where the click may well start
 * before any device has joined, or right after a restart. `onLost` gets the stop that ends the run when its sender has
 * fallen silent; from then on somebody else can lead.
 */
export function publishCue(
  eventId: number, cue: LiveCue, sender: number, keep = false, onLost?: (stop: StreamedCue) => void,
): boolean {
  let room = rooms.get(eventId);
  if (!room) {
    if (!keep || cue.stop || rooms.size >= MAX_ROOMS) return true;
    room = openRoom(eventId);
    expireLater(eventId, room);
  }
  return room.click.take(cue, sender, onLost);
}

/** How many devices have the event open with page sync on. */
export const deviceCount = (eventId: number): number => rooms.get(eventId)?.clients.size ?? 0;

/** Passes on what a device needs to connect to another one directly. A device that has left is skipped. */
export function passSignal(eventId: number, clientId: string, userId: number, to: string, signal: unknown): void {
  const { room } = member(eventId, clientId, userId);
  try {
    room.clients.get(to)?.send('signal', { from: clientId, signal } satisfies LiveSyncSignal);
  } catch {
    // a closed stream; its own cleanup removes it
  }
}

const CLIENT_ID = /^[A-Za-z0-9-]{8,64}$/;

export function parseClientId(raw: unknown): string {
  if (typeof raw !== 'string' || !CLIENT_ID.test(raw)) throw new SyncError(400, (m) => m.invalidDeviceId);
  return raw;
}

function nonNegativeInt(value: unknown, max: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : null;
}

/** Number of a page turn; undefined from older app versions. */
export function parseSeq(raw: unknown): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const seq = nonNegativeInt(typeof raw === 'string' && raw ? Number(raw) : raw, 1_000_000_000);
  if (seq === null) throw new SyncError(400, (m) => m.invalidPosition);
  return seq;
}

/** An offer or answer of a WebRTC connection; a normal one has 1-3 KB. */
const MAX_SIGNAL_LENGTH = 16_000;

export function parseSignal(raw: unknown): { sid: string; offer: string } | { sid: string; answer: string } {
  const { sid, offer, answer } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const sdp = offer ?? answer;
  if (typeof sid !== 'string' || !/^[a-z0-9]{1,32}$/.test(sid) || typeof sdp !== 'string' || sdp.length > MAX_SIGNAL_LENGTH) {
    throw new SyncError(400, (m) => m.invalidSignal);
  }
  return offer !== undefined ? { sid, offer: sdp } : { sid, answer: sdp };
}

export function parsePosition(body: Record<string, unknown>): LiveSyncPosition {
  const position = nonNegativeInt(body.position, 1_000_000);
  const songId = nonNegativeInt(body.songId, Number.MAX_SAFE_INTEGER);
  const index = nonNegativeInt(body.index, 500);
  const block = nonNegativeInt(body.block, 2000);
  const line = nonNegativeInt(body.line ?? 0, 20_000); // older app versions send no line
  if (position === null || songId === null || index === null || block === null || line === null) {
    throw new SyncError(400, (m) => m.invalidPosition);
  }
  return { position, songId, index, block, line, end: body.end === true };
}

const PLACE_KEY = /^[a-z0-9:]{0,64}$/;

export function parseView(raw: unknown): LiveSyncView {
  const view = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const position = nonNegativeInt(view.position, 1_000_000);
  const songId = nonNegativeInt(view.songId, Number.MAX_SAFE_INTEGER);
  const first = nonNegativeInt(view.first, 20_000);
  const last = nonNegativeInt(view.last, 20_000);
  if (position === null || songId === null || first === null || last === null) {
    throw new SyncError(400, (m) => m.invalidPosition);
  }
  const place = view.place ?? '';
  if (typeof place !== 'string' || !PLACE_KEY.test(place)) throw new SyncError(400, (m) => m.invalidPosition);
  return { position, songId, first, last, atStart: view.atStart === true, atEnd: view.atEnd === true, place };
}
