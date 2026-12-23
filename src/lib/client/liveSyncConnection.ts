// The connection of one device to the others of its event (Live sync). Everything goes out on two ways at once:
// directly to the devices in the same Wi-Fi (directPeers.ts), which takes a few milliseconds, and through the server
// (src/app/api/live/sync/[id]/route.ts), which reaches everybody but takes as long as the internet does.
//
// So the same page turn arrives twice, and an old one may arrive after a newer one. Page turns are therefore numbered:
// each gets the highest number seen so far plus one (the device id decides between equal ones), and only a
// page turn that is newer than the current place counts. All devices thus end up at the same place, whatever the order.

import type { LiveSyncMove, LiveSyncPeer, LiveSyncPosition, LiveSyncPresence, LiveSyncSignal, LiveSyncView, LiveSyncViewChange } from "@/lib/liveTypes";
import { DirectPeers, directSupported, type DirectSignal } from "./directPeers";

export type LiveSyncStatus = "off" | "connecting" | "live" | "offline";

export interface LiveSyncState {
  status: LiveSyncStatus;
  /** How many of the other devices are connected directly. */
  direct: number;
  /** Counts the connections made to the server: what this device sees is reported again after each. */
  connection: number;
}

interface Handlers {
  move: (move: LiveSyncMove, initial: boolean) => void;
  view: (change: LiveSyncViewChange) => void;
  /** The other devices that can be reached. */
  peers: (peers: LiveSyncPeer[]) => void;
  state: (state: LiveSyncState) => void;
}

/** The server sends something at least every 5 s (PING_MS there); a stream this quiet is dead, even if it looks open. */
const SILENT_MS = 15_000;
const CONNECT_TIMEOUT_MS = 15_000;
/** Back in the foreground: a stream this quiet is replaced right away. */
const STALE_MS = 7_000;
const RECONNECT_MS = [200, 500, 1_000, 2_000, 4_000];
/** The server answered with an error (e.g. the session expired, the app is being updated). */
const REFUSED_MS = [2_000, 5_000, 15_000];
/** So long after the server's stream broke, the devices only reachable through it still count as there. */
const GRACE_MS = 5_000;
const POST_TIMEOUT_MS = 10_000;
const RESEND_MS = [300, 1_000, 2_000, 4_000];
/** A page turn nobody has seen is given up after this long; the device then joins the group where it is. */
const UNSEEN_MOVE_MS = 10_000;
/** A page turn is sent directly a second time, so a message lost in the Wi-Fi costs no more than this. */
const REPEAT_MS = 100;

interface Stamp { seq: number; from: string }

const stampOf = (move: LiveSyncMove): Stamp => ({ seq: move.seq ?? 0, from: move.from });
const isAfter = (a: Stamp, b: Stamp) => a.seq > b.seq || (a.seq === b.seq && a.from > b.from);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const isView = (v: unknown): v is LiveSyncView => isRecord(v) && [v.position, v.songId, v.first, v.last].every(isCount);
const isPosition = (v: unknown): v is LiveSyncPosition => isRecord(v) && [v.position, v.songId, v.index, v.block].every(isCount);

export class LiveSyncConnection {
  private readonly direct: DirectPeers;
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
  /** The last thing to tell the server, until it has it. */
  private pending: { body: object; tries: number } | null = null;
  private resend: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly eventId: number, private readonly id: string, private readonly on: Handlers) {
    this.direct = new DirectPeers(id, {
      signal: (to, signal) => this.signal(to, signal),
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
    clearTimeout(this.resend);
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
    this.tellServer({ ...pos, seq: move.seq, view });
  }

  /** What this device sees changed. */
  view(view: LiveSyncView): void {
    this.lastView = view;
    this.direct.send({ t: "view", view });
    // a page turn the server has not confirmed yet is not replaced, it goes again with this view
    const waiting = this.pending?.body;
    this.tellServer(waiting && "seq" in waiting ? { ...waiting, view } : { view });
  }

  // --- the server's stream --------------------------------------------------------------------------------

  private connect(): void {
    if (this.stopped) return;
    clearTimeout(this.reconnect);
    this.source?.close();
    this.joined = false;
    this.startedAt = this.heardAt = Date.now();
    const query = new URLSearchParams({ client: this.id, seq: String(this.seq), direct: directSupported() ? "1" : "0" });
    const source = new EventSource(`/api/live/sync/${this.eventId}?${query}`);
    this.source = source;
    const listen = (event: string, handle: (data: unknown) => void) => {
      source.addEventListener(event, (e) => {
        if (this.source !== source) return;
        this.heardAt = Date.now();
        let data: unknown;
        try { data = JSON.parse((e as MessageEvent<string>).data); } catch { return; }
        handle(data);
      });
    };
    listen("ping", () => { /* only shows that the stream is alive */ });
    listen("state", (data) => this.join(data as LiveSyncMove));
    listen("move", (data) => this.receive(data as LiveSyncMove));
    listen("view", (data) => {
      const change = data as LiveSyncViewChange;
      // a direct report came first and may be newer
      if (!this.direct.isOpen(change.id)) this.on.view(change);
    });
    listen("presence", (data) => this.presence(data as LiveSyncPresence));
    listen("signal", (data) => {
      const { from, signal } = data as LiveSyncSignal;
      void this.direct.receive(from, signal as DirectSignal);
    });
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
      if (this.pending) this.post();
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
        if (own.from === this.id) this.tellServer({ ...own.pos, seq: own.seq, view: this.lastView ?? own.view });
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
    this.pending = null;
    this.on.move(move, initial);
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

  // --- to the server --------------------------------------------------------------------------------------

  /** Only the latest is kept: an older page turn or view is of no use to anybody. */
  private tellServer(body: object): void {
    this.pending = { body, tries: 0 };
    if (this.joined) this.post();
  }

  private post(): void {
    clearTimeout(this.resend);
    const { pending } = this;
    if (!pending) return;
    const again = (ms: number) => {
      if (this.pending !== pending || this.stopped) return;
      clearTimeout(this.resend);
      this.resend = setTimeout(() => { if (this.joined) this.post(); }, ms);
    };
    this.request(pending.body).then((status) => {
      if (status === 429) return again(100);
      if (status >= 500) return again(RESEND_MS[Math.min(pending.tries++, RESEND_MS.length - 1)]);
      if (status === 409) {
        // the server does not know this device any more: the stream is dead (it is sent after connecting again)
        if (this.pending === pending && this.joined) this.lost(false);
        return;
      }
      const { current } = this;
      if (status < 300 && current && "seq" in pending.body && current.move.seq === pending.body.seq) current.shared = true;
      if (this.pending === pending) this.pending = null;
    }, () => again(RESEND_MS[Math.min(pending.tries++, RESEND_MS.length - 1)]));
  }

  private signal(to: string, signal: DirectSignal): void {
    if (this.joined) this.request({ to, signal }).catch(() => { /* the attempt times out and is made again */ });
  }

  private async request(body: object): Promise<number> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), POST_TIMEOUT_MS);
    try {
      const res = await fetch(`/api/live/sync/${this.eventId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ client: this.id, ...body }),
        keepalive: true,
        signal: controller.signal,
      });
      return res.status;
    } finally {
      clearTimeout(timeout);
    }
  }

  // --- state ----------------------------------------------------------------------------------------------

  private tick(): void {
    const now = Date.now();
    if (this.source && (this.joined ? now - this.heardAt > SILENT_MS : now - this.startedAt > CONNECT_TIMEOUT_MS)) this.lost(false);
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
