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
import { readCue, type LiveCue } from "@/lib/pageCue";
import { DirectPeers, directSupported, type DirectSignal } from "./directPeers";
import { isAfter, isCount, isPosition, isRecord, isView, stampOf } from "./messages";
import { ServerOutbox } from "./serverOutbox";
import { openServerStream } from "./serverStream";
import type { LiveSyncState, LiveSyncStatus } from "./state";

interface Handlers {
  move: (move: LiveSyncMove, initial: boolean) => void;
  view: (change: LiveSyncViewChange) => void;
  cue: (cue: LiveCue) => void;
  /** The other devices that can be reached. */
  peers: (peers: LiveSyncPeer[]) => void;
  state: (state: LiveSyncState) => void;
}

/**
 * The server sends something at least every 5 s (PING_MS there); a stream this quiet is dead, even if it looks open.
 */
const SILENT_MS = 15_000;
const CONNECT_TIMEOUT_MS = 15_000;
/** Back in the foreground: a stream this quiet is replaced right away. */
const STALE_MS = 7_000;
const RECONNECT_MS = [200, 500, 1_000, 2_000, 4_000];
/** The server answered with an error (e.g. the session expired, the app is being updated). */
const REFUSED_MS = [2_000, 5_000, 15_000];
/** So long after the server's stream broke, the devices only reachable through it still count as there. */
const GRACE_MS = 5_000;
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
  private attempt = 0;
  private startedAt = 0;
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

  /** Highest number of a page turn seen so far. */
  private seq = 0;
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
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    clearInterval(this.timer);
    clearTimeout(this.reconnect);
    this.server.stop();
    document.removeEventListener("visibilitychange", this.onVisible);
    window.removeEventListener("online", this.onOnline);
    this.source?.close();
    this.direct.stop();
  }

  /** This device turned the page: tells the others, who follow, and what it sees there. */
  move(pos: LiveSyncPosition, view: LiveSyncView): void {
    const move: LiveSyncMove = { pos, by: "", from: this.id, view, seq: ++this.seq };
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
    const query = new URLSearchParams({ client: this.id, seq: String(this.seq), direct: directSupported() ? "1" : "0" });
    const source = openServerStream(`/api/live/sync/${this.eventId}?${query}`, {
      ping: () => { /* only shows that the stream is alive */ },
      state: (move) => this.join(move),
      move: (move) => this.receive(move),
      view: (change) => {
        // a direct report came first and may be newer
        if (!this.direct.isOpen(change.id)) this.on.view(change);
      },
      cue: (data) => {
        const cue = readCue(data);
        if (cue) this.on.cue(cue);
      },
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
    const waits = refused ? REFUSED_MS : RECONNECT_MS;
    clearTimeout(this.reconnect);
    this.reconnect = setTimeout(() => this.connect(), waits[Math.min(this.attempt++, waits.length - 1)]);
    this.changed();
  }

  private presence(data: LiveSyncPresence & { error?: string }): void {
    if (data.error) {
      this.attempt = REFUSED_MS.length;
      this.lost(true);
      return;
    }
    this.seq = Math.max(this.seq, data.seq ?? 0);
    // what a directly connected device sees it says itself, sooner
    this.known = new Map(data.clients.filter((c) => c.id !== this.id)
      .map((c) => [c.id, this.direct.isOpen(c.id) ? { ...c, view: undefined } : c]));
    for (const c of data.clients) this.names.set(c.id, c.name);
    this.freshViews = true;
    if (!this.joined) {
      this.joined = true;
      this.refused = false;
      this.attempt = 0;
      this.connection++;
      this.server.flush();
    }
    this.direct.update([...this.known.values()].filter((c) => c.direct).map((c) => c.id));
    this.changed();
  }

  /** Where the group is according to the server, right after connecting. */
  private join(move: LiveSyncMove): void {
    this.seq = Math.max(this.seq, move.seq ?? 0);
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
    this.seq = Math.max(this.seq, move.seq ?? 0);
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
    const { current } = this;
    if (current && "seq" in body && current.move.seq === body.seq) current.shared = true;
  }

  private receiveDirect(from: string, data: Record<string, unknown>): void {
    if (data.t === "view" && isView(data.view)) {
      this.on.view({ id: from, view: data.view });
    } else if (data.t === "move" && isRecord(data.move)) {
      const { pos, seq, from: by, view } = data.move;
      if (!isPosition(pos) || !isCount(seq) || typeof by !== "string") return;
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
    if (this.source && (this.joined ? now - this.heardAt > SILENT_MS : now - this.startedAt > CONNECT_TIMEOUT_MS))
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

  private connectNow(): void {
    if (this.joined) this.lostAt = Date.now();
    this.attempt = 0;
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
    const state: LiveSyncState = { status, direct: open.length, connection: this.connection };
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
