// What a device tells the server (POST /api/live/sync/[id]): the latest page turn or view, sent again until the
// server has it, and the signals for direct connections.

import type { DirectSignal } from "./directPeers";

const POST_TIMEOUT_MS = 10_000;
const RESEND_MS = [300, 1_000, 2_000, 4_000];
const TOO_FAST_MS = 100;

interface Handlers {
  /** The server has taken this device into the event, so it accepts messages. */
  ready: () => boolean;
  /** The server does not know this device any more. */
  forgotten: () => void;
  /** The server has a message. */
  delivered: (body: object) => void;
}

export class ServerOutbox {
  /** The last thing to tell the server, until it has it. */
  private pending: { body: object; tries: number } | null = null;
  private resend: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;

  constructor(private readonly eventId: number, private readonly id: string, private readonly on: Handlers) {}

  /** The message the server has not confirmed yet. */
  get waiting(): object | null {
    return this.pending?.body ?? null;
  }

  /** Only the latest is kept: an older page turn or view is of no use to anybody. */
  tell(body: object): void {
    this.pending = { body, tries: 0 };
    if (this.on.ready()) this.flush();
  }

  clear(): void {
    this.pending = null;
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.resend);
  }

  /** Sends what is waiting. */
  flush(): void {
    clearTimeout(this.resend);
    const { pending } = this;
    if (!pending) return;
    this.request(pending.body).then(
      (status) => this.answered(pending, status),
      () => this.again(pending, this.nextWait(pending)),
    );
  }

  signal(to: string, signal: DirectSignal): void {
    if (!this.on.ready()) return;
    this.request({ to, signal }).catch(() => { /* the attempt times out and is made again */ });
  }

  private answered(pending: { body: object; tries: number }, status: number): void {
    if (status === 429) return this.again(pending, TOO_FAST_MS);
    if (status >= 500) return this.again(pending, this.nextWait(pending));
    if (status === 409) {
      // the stream is dead (the message is sent after connecting again)
      if (this.pending === pending && this.on.ready()) this.on.forgotten();
      return;
    }
    if (status < 300) this.on.delivered(pending.body);
    if (this.pending === pending) this.pending = null;
  }

  private nextWait(pending: { tries: number }): number {
    return RESEND_MS[Math.min(pending.tries++, RESEND_MS.length - 1)];
  }

  private again(pending: object, ms: number): void {
    if (this.pending !== pending || this.stopped) return;
    clearTimeout(this.resend);
    this.resend = setTimeout(() => { if (this.on.ready()) this.flush(); }, ms);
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
}
