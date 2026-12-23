// Direct connections between the devices of an event (Live sync): WebRTC data channels, so a page turn goes straight
// to the other iPads over the Wi-Fi and does not wait for a slow internet connection, or need one at all once connected.
//
// The devices find each other through the server (it passes on the offers and answers, see liveSyncConnection.ts).
// No STUN or TURN server is used on purpose: only addresses in the local network are tried, so devices in different
// networks, or in a Wi-Fi that keeps its devices apart (many guest networks), do not connect and stay with the server.

/** What two devices exchange through the server to connect. `sid` names the attempt. */
export type DirectSignal = { sid: string; offer: string } | { sid: string; answer: string };

interface Peer {
  sid: string;
  pc: RTCPeerConnection;
  channel: RTCDataChannel | null;
  startedAt: number;
  /** When something was last heard on the open channel; 0 = not open yet. */
  heardAt: number;
}

interface Handlers {
  signal: (to: string, signal: DirectSignal) => void;
  message: (from: string, data: Record<string, unknown>) => void;
  /** A channel opened. */
  open: (id: string) => void;
  /** A channel opened or closed. */
  change: () => void;
}

/** More devices than this do not all connect to each other; the rest is served by the server alone. */
const MAX_DEVICES = 16;
const PING_MS = 2_000;
/** An open channel this quiet is given up: the device sleeps or left the Wi-Fi. */
const SILENT_MS = 7_000;
/** Both directions of a very slow internet connection fit in here. */
const CONNECT_TIMEOUT_MS = 20_000;
const RETRY_MS = [1_000, 5_000, 15_000, 60_000];
/** The addresses are collected before anything is sent, so an offer is one message; normally done in a moment. */
const GATHER_TIMEOUT_MS = 1_500;

export const directSupported = () => typeof RTCPeerConnection !== "undefined";

const newSid = () => Math.random().toString(36).slice(2, 12);

function gathered(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, GATHER_TIMEOUT_MS);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState !== "complete") return;
      clearTimeout(timer);
      resolve();
    });
  });
}

export class DirectPeers {
  private readonly peers = new Map<string, Peer>();
  /** Failed attempts per device and when to try again. */
  private readonly retries = new Map<string, { count: number; at: number }>();
  private wanted: string[] = [];
  private pingedAt = 0;
  private stopped = false;

  constructor(private readonly id: string, private readonly on: Handlers) {}

  isOpen(id: string): boolean {
    return !!this.peers.get(id)?.heardAt;
  }

  openIds(): string[] {
    return [...this.peers.keys()].filter((id) => this.isOpen(id));
  }

  /** The other devices to be connected with, as the server knows them. */
  update(ids: string[]): void {
    // every device comes to the same choice, as all know the same list
    const mesh = [...ids, this.id].sort().slice(0, MAX_DEVICES);
    this.wanted = mesh.includes(this.id) ? mesh.filter((id) => id !== this.id) : [];
    // an open channel stays: the server may have lost the device's stream while the Wi-Fi still works
    for (const id of [...this.peers.keys()]) if (!this.wanted.includes(id) && !this.isOpen(id)) this.close(id);
    for (const id of [...this.retries.keys()]) if (!this.wanted.includes(id)) this.retries.delete(id);
    this.connectMissing();
  }

  /** Try all devices again now (back in the foreground, network changed). */
  retryNow(): void {
    this.retries.clear();
    this.connectMissing();
  }

  /** To be called about every second. */
  tick(): void {
    const now = Date.now();
    for (const [id, peer] of [...this.peers]) {
      if (peer.heardAt ? now - peer.heardAt > SILENT_MS : now - peer.startedAt > CONNECT_TIMEOUT_MS) this.failed(id, peer);
    }
    if (now - this.pingedAt >= PING_MS) {
      this.pingedAt = now;
      this.send({ t: "ping" });
    }
    this.connectMissing();
  }

  /** Sends to all directly connected devices; returns to how many. */
  send(data: object, only?: string): number {
    const text = JSON.stringify(data);
    let sent = 0;
    for (const [id, { channel, heardAt }] of this.peers) {
      if (!heardAt || channel?.readyState !== "open" || (only && id !== only)) continue;
      try {
        channel.send(text);
        sent++;
      } catch { /* closing; its close event follows */ }
    }
    return sent;
  }

  /** An offer or answer of another device, passed on by the server. */
  async receive(from: string, signal: DirectSignal): Promise<void> {
    if (this.stopped || !directSupported()) return;
    if ("answer" in signal) {
      const peer = this.peers.get(from);
      if (peer?.sid !== signal.sid || peer.pc.signalingState !== "have-local-offer") return;
      try {
        await peer.pc.setRemoteDescription({ type: "answer", sdp: signal.answer });
      } catch {
        this.failed(from, peer);
      }
      return;
    }
    const before = this.isOpen(from);
    this.close(from);
    if (before) this.on.change();
    const peer = this.create(from, signal.sid);
    peer.pc.ondatachannel = (e) => this.useChannel(from, peer, e.channel);
    try {
      await peer.pc.setRemoteDescription({ type: "offer", sdp: signal.offer });
      await peer.pc.setLocalDescription(await peer.pc.createAnswer());
      await gathered(peer.pc);
      const answer = peer.pc.localDescription?.sdp;
      if (answer && this.peers.get(from) === peer) this.on.signal(from, { sid: signal.sid, answer });
    } catch {
      this.failed(from, peer);
    }
  }

  stop(): void {
    this.stopped = true;
    this.send({ t: "bye" });
    for (const id of [...this.peers.keys()]) this.close(id);
  }

  private connectMissing(): void {
    if (this.stopped || !directSupported()) return;
    const now = Date.now();
    for (const id of this.wanted) {
      // of two devices the one with the lower id calls, so they never call each other at the same time
      if (this.id > id || this.peers.has(id) || (this.retries.get(id)?.at ?? 0) > now) continue;
      void this.call(id);
    }
  }

  private async call(id: string): Promise<void> {
    const peer = this.create(id, newSid());
    try {
      // unordered: a lost message does not hold up the next page turn (they are numbered, see liveSyncConnection.ts)
      this.useChannel(id, peer, peer.pc.createDataChannel("sync", { ordered: false }));
      await peer.pc.setLocalDescription(await peer.pc.createOffer());
      await gathered(peer.pc);
      const offer = peer.pc.localDescription?.sdp;
      if (offer && this.peers.get(id) === peer) this.on.signal(id, { sid: peer.sid, offer });
    } catch {
      this.failed(id, peer);
    }
  }

  private create(id: string, sid: string): Peer {
    const pc = new RTCPeerConnection({ iceServers: [] });
    const peer: Peer = { sid, pc, channel: null, startedAt: Date.now(), heardAt: 0 };
    this.peers.set(id, peer);
    pc.onconnectionstatechange = () => { if (pc.connectionState === "failed") this.failed(id, peer); };
    return peer;
  }

  private useChannel(id: string, peer: Peer, channel: RTCDataChannel): void {
    peer.channel = channel;
    const opened = () => {
      if (this.peers.get(id) !== peer || peer.heardAt) return;
      peer.heardAt = Date.now();
      this.retries.delete(id);
      this.on.change();
      this.on.open(id);
    };
    channel.onopen = opened;
    channel.onclose = () => this.failed(id, peer);
    channel.onmessage = (e) => {
      if (this.peers.get(id) !== peer) return;
      opened();
      peer.heardAt = Date.now();
      let data: unknown;
      try { data = JSON.parse(String(e.data)); } catch { return; }
      if (typeof data !== "object" || data === null) return;
      const message = data as Record<string, unknown>;
      if (message.t === "bye") this.failed(id, peer);
      else if (message.t !== "ping") this.on.message(id, message);
    };
    if (channel.readyState === "open") opened();
  }

  private failed(id: string, peer: Peer): void {
    if (this.peers.get(id) !== peer) return;
    const wasOpen = !!peer.heardAt;
    this.close(id);
    const count = this.retries.get(id)?.count ?? 0;
    this.retries.set(id, { count: count + 1, at: Date.now() + RETRY_MS[Math.min(count, RETRY_MS.length - 1)] });
    if (wasOpen) this.on.change();
  }

  private close(id: string): void {
    const peer = this.peers.get(id);
    if (!peer) return;
    this.peers.delete(id);
    try { peer.channel?.close(); } catch { /* already closed */ }
    peer.pc.close();
  }
}
