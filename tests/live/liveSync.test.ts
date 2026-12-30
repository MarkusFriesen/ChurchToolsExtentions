// Devices that turn pages together: the connection of the app (client/liveSync) with the rooms of the server
// (server/liveSync), without a network in between.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import type { LiveSyncMove, LiveSyncPosition, LiveSyncView } from '@/lib/liveTypes';
import { LiveSyncConnection } from '@/lib/client/liveSync/connection';
import { joinRoom, parsePosition, parseSeq, parseView, publishMove, publishView, SyncError } from '@/lib/server/liveSync';

const EVENT = 7;
const HIGHEST = 1_000_000_000;
let up = true;
const streams = new Set<Stream>();
const rooms = (globalThis as unknown as { __liveSyncRooms: Map<number, unknown> }).__liveSyncRooms;

/** GET /api/live/sync/[id] */
class Stream {
  static readonly CLOSED = 2;
  readyState = 0;
  onerror: (() => void) | null = null;
  private readonly listeners = new Map<string, (e: { data: string }) => void>();
  private leave: (() => void) | null = null;

  constructor(url: string) {
    streams.add(this);
    const query = new URL(url, 'http://hub').searchParams;
    const id = query.get('client') ?? '';
    setImmediate(() => {
      if (!streams.has(this)) return;
      if (!up) return this.break();
      try {
        this.leave = joinRoom(EVENT, {
          id, userId: 1, name: id, direct: false, seq: parseSeq(query.get('seq')) ?? 0,
          send: (name, data) => {
            const text = JSON.stringify(data);
            setImmediate(() => { if (streams.has(this)) this.listeners.get(name)?.({ data: text }); });
          },
        });
      } catch {
        this.readyState = Stream.CLOSED;
        this.break();
      }
    });
  }

  addEventListener(name: string, listener: (e: { data: string }) => void) { this.listeners.set(name, listener); }
  close() {
    streams.delete(this);
    this.leave?.();
  }

  break() {
    this.close();
    this.onerror?.();
  }
}

/** POST /api/live/sync/[id] */
async function post(_: string, { body }: { body: string }) {
  if (!up) throw new TypeError('fetch failed');
  const said = JSON.parse(body) as Record<string, unknown>;
  const view = said.view === undefined ? undefined : parseView(said.view);
  try {
    if (view && said.position === undefined) publishView(EVENT, String(said.client), 1, view);
    else publishMove(EVENT, String(said.client), 1, parsePosition(said), view, parseSeq(said.seq));
    return { status: 204 };
  } catch (err) {
    if (err instanceof SyncError) return { status: err.status };
    throw err;
  }
}

const page = { addEventListener: () => undefined, removeEventListener: () => undefined, visibilityState: 'visible' };
Object.assign(globalThis, { document: page, window: page, EventSource: Stream, fetch: post });

const view: LiveSyncView = { position: 1, songId: 1, first: 0, last: 9, atStart: true, atEnd: false };
const place = (block: number): LiveSyncPosition => ({ position: 1, songId: 1, index: 0, block, line: 0, end: false });

class Device {
  readonly followed: number[] = [];
  last: LiveSyncMove | null = null;
  others = 0;
  readonly connection: LiveSyncConnection;
  readonly id: string;
  constructor(id: string) {
    this.id = id;
    this.connection = new LiveSyncConnection(EVENT, id, {
      move: (move) => { this.last = move; this.followed.push(move.pos.block); },
      peers: (peers) => { this.others = peers.length; },
      view: () => undefined, cue: () => undefined, clock: () => undefined, state: () => undefined,
    });
    devices.push(this);
  }

  turn(block: number) { this.connection.move(place(block), view); }
  /** A page turn of another device that arrives directly, over WebRTC. */
  hearDirectly(block: number, seq: number, from = 'intruder') {
    this.connection['receiveDirect'](from, { t: 'move', move: { pos: place(block), seq, from } });
  }

  get joined() { return this.connection['joined']; }
}
let devices: Device[] = [];

async function until(what: () => boolean, name: string) {
  const end = Date.now() + 5_000;
  while (!what()) {
    if (Date.now() > end) assert.fail(`not in time: ${name}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
/** One device turns the page, and the other ones have to follow. */
async function follows(turns: Device, block: number, ...followers: Device[]) {
  turns.turn(block);
  for (const device of followers) await until(() => device.last?.pos.block === block, `${device.id} at ${block}`);
}
async function together(...ids: string[]) {
  const all = ids.map((id) => new Device(id));
  await until(() => all.every((d) => d.others === ids.length - 1), 'all there');
  return all;
}
const restartHub = () => {
  for (const stream of [...streams]) stream.break();
  rooms.clear();
};

beforeEach(() => { devices = []; up = true; });
afterEach(() => {
  devices.forEach((d) => d.connection.stop());
  rooms.clear();
});

test('everybody follows every page turn, whoever makes it', async () => {
  const [a, b, c] = await together('device-a', 'device-b', 'device-c');
  for (const block of [1, 2, 3]) await follows(a, block, b, c);
  await follows(b, 4, a, c);
  await follows(c, 5, a, b);
  assert.deepEqual([a.followed, b.followed, c.followed], [[4, 5], [1, 2, 3, 5], [1, 2, 3, 4]]);
  assert.equal(a.last?.seq, 5);
  // one that joins later is at the same place, and its page turns count
  const late = new Device('device-l');
  await until(() => late.last?.pos.block === 5, 'the late one');
  await follows(late, 6, a, b, c);
});

test('a device that comes with the highest number there is does not stop the others', async () => {
  const [a, b] = await together('device-a', 'device-b');
  await follows(a, 1, b);
  joinRoom(EVENT, { id: 'intruder', userId: 9, name: '', direct: false, seq: HIGHEST, send: () => undefined });
  await until(() => a.others === 2 && b.others === 2, 'the intruder is there');
  for (const seq of [HIGHEST, HIGHEST - 1]) {
    assert.throws(() => publishMove(EVENT, 'intruder', 9, place(9), undefined, seq), { status: 400 });
  }
  await follows(a, 2, b);
  await follows(b, 3, a);
  for (const stream of [...streams]) stream.break();
  await until(() => a.joined && b.joined, 'connected again');
  await follows(a, 4, b);
  const late = new Device('device-l');
  await until(() => late.last?.pos.block === 4, 'the late one');
  await follows(late, 5, a, b);
});

test('nor does one that sends such numbers directly, all at once or in steps', async () => {
  const [a, b] = await together('device-a', 'device-b');
  await follows(a, 1, b);
  for (const seq of [Number.MAX_SAFE_INTEGER, HIGHEST]) a.hearDirectly(9, seq);
  assert.equal(a.last, null);
  for (let seq = 4_000; seq < 100_000; seq += 4_000) a.hearDirectly(9, seq);
  await follows(a, 2, b);
  await follows(b, 3, a);
});

test('a page turn of a device in the same Wi-Fi counts before the server has it', async () => {
  const [a, b] = await together('device-a', 'device-b');
  await follows(a, 1, b);
  b.hearDirectly(2, 2, 'device-a');
  b.hearDirectly(1, 1, 'device-a'); // late
  assert.deepEqual(b.followed, [1, 2]);
  await follows(b, 3, a);
  assert.equal(a.last?.seq, 3);
});

test('after a broken connection it goes on, with what was turned in the meantime', async () => {
  const [a, b] = await together('device-a', 'device-b');
  await follows(a, 1, b);
  [...streams][0].break();
  assert.equal(a.joined, false);
  await follows(a, 2, b);
  await follows(b, 3, a);
});

test('a hub that has restarted knows no numbers, and takes those of the devices', async () => {
  const [a, b] = await together('device-a', 'device-b');
  for (const block of [1, 2, 3]) await follows(a, block, b);
  // as after many services with the page left open
  for (const device of [a, b]) device.connection['numbers'].fromServer(9_000);
  restartHub();
  await until(() => a.others === 1 && b.others === 1 && a.joined && b.joined, 'connected again');
  await follows(a, 4, b);
  assert.equal(b.last?.seq, 9_001);
  await follows(b, 5, a);
});

test('without the server the last page turn waits, also for one that has restarted', async () => {
  const [a, b] = await together('device-a', 'device-b');
  await follows(a, 1, b);
  up = false;
  restartHub();
  a.turn(2);
  await new Promise((resolve) => setTimeout(resolve, 300));
  a.turn(3);
  assert.deepEqual(b.followed, [1]);
  up = true;
  await until(() => b.last?.pos.block === 3, 'the last page turn');
  assert.deepEqual(b.followed, [1, 3]);
  await follows(b, 4, a);
});
