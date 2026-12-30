// The connection of one device to the others of its event (Live sync). Everything goes out on two ways at once:
// directly to the devices in the same Wi-Fi (directPeers.ts), which takes a few milliseconds, and through the server
// (src/app/api/live/sync/[id]/route.ts), which reaches everybody but takes as long as the internet does.
//
// So the same page turn arrives twice, and an old one may arrive after a newer one. Page turns are therefore numbered:
// each gets the highest number seen so far plus one (the device id decides between equal ones), and only a
// page turn that is newer than the current place counts. All devices thus end up at the same place, whatever the order.

import type {
  LiveSyncMove, LiveSyncPeer, LiveSyncPosition, LiveSyncPresence, LiveSyncView, LiveSyncViewChange,
} from "@/lib/liveTypes";
import type { StreamedCue } from "@/lib/pageCue";
import { DirectPeers, directSupported, type DirectSignal } from "./directPeers";
import { isAfter, isCount, isPosition, isRecord, isView, stampOf } from "./messages";
import { Retry, SILENT_MS, STALE_MS } from "./retry";
import { ServerClocks, type ServerClock } from "./serverClock";
import { ServerOutbox } from "./serverOutbox";
import { openServerStream } from "./serverStream";
import type { LiveSyncState, LiveSyncStatus } from "./state";
import { steadyNow } from "./steadyClock";
import { TurnNumbers } from "./turnNumbers";

interface Handlers {
  move: (move: LiveSyncMove, initial: boolean) => void;
  view: (change: LiveSyncViewChange) => void;
  /** `sentAt`: when the server sent it, on the server's `clock`. The device may know that one better later: `clock`. */
  cue: (cue: StreamedCue, sentAt: number, clock: ServerClock) => void;
  clock: () => void;
  /** The other devices that can be reached. */
  peers: (peers: LiveSyncPeer[]) => void;
  state: (state: LiveSyncState) => void;
}

/** So long after the server's stream broke, the devices only reachable through it still count as there. */
const GRACE_MS = 5_000;
/** The stream counts as there for so long after it broke: mostly it is back by then, which is worth no notice. */
const BLIP_MS = 1_500;
/** A page turn nobody has seen is given up after this long; the device then joins the group where it is. */
const UNSEEN_MOVE_MS = 10_000;
/** A page turn is sent directly a second time, so a message lost in the Wi-Fi costs no more than this. */
const REPEAT_MS = 100;

export class LiveSyncConnection {
  private readonly direct: DirectPeers;
  private readonly server: ServerOutbox;
  private source: EventSource | null = null;
  /** The server has taken this device into the event. */
  private joined = false;
  private refused = false;
  private readonly retry = new Retry();
  private startedAt = 0;
  private readonly clocks = new ServerClocks();
  private heardAt = 0;
  private lostAt = 0;
  private reconnect: ReturnType<typeof setTimeout> | undefined;
  private readonly timer: ReturnType<typeof setInterval>;
  private stopped = false;
  private connection = 0;

  /** The devices the server knows. */
  private known = new Map<string, LiveSyncPeer>();
  /** Names of all devices seen so far. */
  private readonly names = new Map<string, string>();
  /** `known` holds views that were not passed on yet. */
  private freshViews = false;
  private sentState = "";

  private readonly numbers = new TurnNumbers();
  /** The group's place, and whether another device or the server knows it. */
  private current: { move: LiveSyncMove; at: number; shared: boolean } | null = null;
  private lastView: LiveSyncView | null = null;

  constructor(private readonly eventId: number, private readonly id: string, private readonly on: Handlers) {
    this.server = new ServerOutbox(eventId, id, {
      ready: () => this.joined,
      forgotten: () => this.lost(false),
      delivered: (body) => this.delivered(body),
    });
    this.direct = new DirectPeers(id, {
      signal: (to, signal) => this.server.signal(to, signal),
      message: (from, data) => this.receiveDirect(from, data),
      open: (peer) => this.greet(peer),
      change: () => this.changed(),
    });
    this.timer = setInterval(() => this.tick(), 1_000);
    document.addEventListener("visibilitychange", this.onVisible);
    window.addEventListener("online", this.onOnline);
    window.addEventListener("offline", this.onOffline);
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    clearInterval(this.timer);
    clearTimeout(this.reconnect);
    this.server.stop();
    document.removeEventListener("visibilitychange", this.onVisible);
    window.removeEventListener("online", this.onOnline);
    window.removeEventListener("offline", this.onOffline);
    this.source?.close();
    this.direct.stop();
  }

  /** This device turned the page: tells the others, who follow, and what it sees there. */
  move(pos: LiveSyncPosition, view: LiveSyncView): void {
    const move: LiveSyncMove = { pos, by: "", from: this.id, view, seq: this.numbers.next() };
    this.lastView = view;
    const reached = this.direct.send({ t: "move", move });
    if (reached) setTimeout(() => { if (this.current?.move === move) this.direct.send({ t: "move", move }); }, REPEAT_MS);
    this.current = { move, at: Date.now(), shared: reached > 0 };
    this.server.tell({ ...pos, seq: move.seq, view });
  }

  /** What this device sees changed. */
  view(view: LiveSyncView): void {
    this.lastView = view;
    this.direct.send({ t: "view", view });
    // a page turn the server has not confirmed yet is not replaced, it goes again with this view
    const { waiting } = this.server;
    this.server.tell(waiting && "seq" in waiting ? { ...waiting, view } : { view });
  }

  // --- the server's stream --------------------------------------------------------------------------------

  private connect(): void {
    if (this.stopped) return;
    clearTimeout(this.reconnect);
    this.source?.close();
    this.joined = false;
    this.startedAt = this.heardAt = Date.now();
    const query = new URLSearchParams({ client: this.id, seq: String(this.numbers.highest), direct: directSupported() ? "1" : "0" });
    const source = openServerStream(`/api/live/sync/${this.eventId}?${query}`, {
      hello: (boot) => this.clocks.hello(boot),
      ping: (sentAt) => { if (this.clocks.current.heard(sentAt, steadyNow())) this.on.clock(); },
      state: (move) => this.join(move),
      move: (move) => { this.numbers.fromServer(move.seq); this.receive(move); },
      view: (change) => {
        // a direct report came first and may be newer
        if (!this.direct.isOpen(change.id)) this.on.view(change);
      },
      cue: (cue) => { this.on.cue(cue, ...this.clocks.sent(cue.sentAt, steadyNow())); this.on.clock(); },
      presence: (data) => this.presence(data),
      signal: ({ from, signal }) => void this.direct.receive(from, signal as DirectSignal),
    }, (stream) => {
      if (this.source !== stream) return false;
      this.heardAt = Date.now();
      return true;
    });
    this.source = source;
    source.onerror = () => {
      if (this.source === source) this.lost(source.readyState === EventSource.CLOSED);
    };
    this.changed();
  }

  /** The stream broke: connects again soon, without the browser's own wait of several seconds. */
  private lost(refused: boolean): void {
    if (this.stopped) return;
    this.source?.close();
    this.source = null;
    if (this.joined) this.lostAt = Date.now();
    this.joined = false;
    this.refused = refused;
    clearTimeout(this.reconnect);
    this.reconnect = setTimeout(() => this.connect(), this.retry.nextWait(refused));
    this.changed();
  }

  private presence(data: LiveSyncPresence & { error?: string }): void {
    if (data.error) {
      this.retry.turnedAway();
      this.lost(true);
      return;
    }
    this.numbers.fromServer(data.seq);
    // what a directly connected device sees it says itself, sooner
    this.known = new Map(data.clients.filter((c) => c.id !== this.id)
      .map((c) => [c.id, this.direct.isOpen(c.id) ? { ...c, view: undefined } : c]));
    for (const c of data.clients) this.names.set(c.id, c.name);
    this.freshViews = true;
    if (!this.joined) {
      this.joined = true;
      this.refused = false;
      this.retry.connected(Date.now() - this.startedAt);
      this.connection++;
      this.server.flush();
    }
    this.direct.update([...this.known.values()].filter((c) => c.direct).map((c) => c.id));
    this.changed();
  }

  /** Where the group is according to the server, right after connecting. */
  private join(move: LiveSyncMove): void {
    this.numbers.fromServer(move.seq);
    const { current } = this;
    if (current) {
      const own = current.move;
      if (own.seq === move.seq && own.from === move.from) {
        current.shared = true;
        return;
      }
      if (!isAfter(stampOf(move), stampOf(own)) && (current.shared || Date.now() - current.at < UNSEEN_MOVE_MS)) {
        // the server missed the newer one (no internet); who turned that page tells it
        if (own.from === this.id) this.server.tell({ ...own.pos, seq: own.seq, view: this.lastView ?? own.view });
        return;
      }
    }
    this.follow(move, true);
  }

  // --- page turns of the others ---------------------------------------------------------------------------

  private receive(move: LiveSyncMove): void {
    if (move.from === this.id) return;
    if (this.current && !isAfter(stampOf(move), stampOf(this.current.move))) return;
    this.follow(move, false);
  }

  private follow(move: LiveSyncMove, initial: boolean): void {
    this.current = { move, at: Date.now(), shared: true };
    this.server.clear();
    this.on.move(move, initial);
  }

  /** The server has a page turn of this device: the others can hear of it. */
  private delivered(body: object): void {
    if (!("seq" in body) || typeof body.seq !== "number") return;
    this.numbers.fromServer(body.seq);
    if (this.current?.move.seq === body.seq) this.current.shared = true;
  }

  private receiveDirect(from: string, data: Record<string, unknown>): void {
    if (data.t === "view" && isView(data.view)) {
      this.on.view({ id: from, view: data.view });
    } else if (data.t === "move" && isRecord(data.move)) {
      const { pos, seq, from: by, view } = data.move;
      if (!isPosition(pos) || !isCount(seq) || typeof by !== "string" || !this.numbers.fromDevice(seq)) return;
      this.receive({ pos, by: this.names.get(by) ?? "", from: by, seq, view: isView(view) ? view : undefined });
    }
  }

  /** A device was just connected directly: tells it where the group is and what this device sees. */
  private greet(peer: string): void {
    if (this.current?.shared) this.direct.send({ t: "move", move: this.current.move }, peer);
    if (this.lastView) this.direct.send({ t: "view", view: this.lastView }, peer);
  }

  // --- state ----------------------------------------------------------------------------------------------

  private tick(): void {
    const now = Date.now();
    if (this.source && (this.joined ? now - this.heardAt > SILENT_MS : now - this.startedAt > this.retry.timeout()))
      this.lost(false);
    this.direct.tick();
    this.changed();
  }

  private readonly onVisible = () => {
    if (document.visibilityState !== "visible") return;
    this.direct.retryNow();
    if (!this.joined || Date.now() - this.heardAt > STALE_MS) this.connectNow();
  };

  private readonly onOnline = () => {
    this.direct.retryNow();
    if (!this.joined) this.connectNow();
  };

  /** The Wi-Fi is gone: no need to wait until the stream has been quiet for long. */
  private readonly onOffline = () => { if (this.joined) this.lost(false); };

  private connectNow(): void {
    if (this.joined) this.lostAt = Date.now();
    this.retry.reset();
    this.connect();
  }

  /** Reports the state and the reachable devices, if they changed. */
  private changed(): void {
    if (this.stopped) return;
    const viaServer = this.joined || (this.lostAt > 0 && Date.now() - this.lostAt < GRACE_MS);
    const open = this.direct.openIds();
    const peers = [...this.known.values()].filter((p) => viaServer || open.includes(p.id));
    // the server may have lost a device that is still there
    for (const id of open) if (!this.known.has(id)) peers.push({ id, name: this.names.get(id) ?? "" });
    const status: LiveSyncStatus = viaServer || open.length ? "live"
      : this.refused || navigator.onLine === false ? "offline" : "connecting";
    const server = this.joined || (this.lostAt > 0 && Date.now() - this.lostAt < BLIP_MS);
    const state: LiveSyncState = { status, server, direct: open.length, connection: this.connection };
    const key = JSON.stringify([state, peers.map((p) => p.id)]);
    if (key === this.sentState && !this.freshViews) return;
    this.sentState = key;
    this.freshViews = false;
    this.on.peers(peers);
    this.on.state(state);
    // passed on once: the next time these would be older than what the devices reported since
    for (const [id, p] of this.known) if (p.view) this.known.set(id, { ...p, view: undefined });
  }
}
