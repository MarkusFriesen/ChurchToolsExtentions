// When to give up the server's stream or an attempt to open it, and when to try again. A device that has lost the Wi-Fi
// for a moment is to be back a second or two after it.

/** The server sends something every 2 s (PING_MS there); a stream this quiet is dead, even if it looks open. */
export const SILENT_MS = 6_000;
/** Back in the foreground: a stream this quiet is replaced right away. */
export const STALE_MS = 3_500;

/** The last one repeats. */
const WAITS_MS = [200, 500, 1_000];
/** The server answered with an error (e.g. the session expired, the app is being updated). */
const REFUSED_MS = [2_000, 5_000, 15_000];

const CONNECT_TIMEOUT_MS = 15_000;
const MIN_CONNECT_TIMEOUT_MS = 1_500;
const FULL_TIMEOUT_EVERY = 5;

export class Retry {
  private attempt = 0;
  /** How long the last successful attempt took. */
  private tookMs = Infinity;

  connected(tookMs: number): void {
    this.attempt = 0;
    this.tookMs = tookMs;
  }

  /** Something has changed (Wi-Fi, foreground): the next attempts come quickly. */
  reset(): void { this.attempt = 0; }

  /** The server does not take this device: the longest wait. */
  turnedAway(): void { this.attempt = REFUSED_MS.length; }

  /** The wait before the next attempt. */
  nextWait(refused: boolean): number {
    const waits = refused ? REFUSED_MS : WAITS_MS;
    return waits[Math.min(this.attempt++, waits.length - 1)];
  }

  /**
   * How long this attempt may take. One made without Wi-Fi may hang on after the Wi-Fi is back, so a device that was
   * connected before gives up soon, going by how long it took then. Every few attempts it waits the full time, in case
   * the way to the server has become slow.
   */
  timeout(): number {
    if (this.attempt % FULL_TIMEOUT_EVERY === FULL_TIMEOUT_EVERY - 1) return CONNECT_TIMEOUT_MS;
    return Math.min(CONNECT_TIMEOUT_MS, Math.max(MIN_CONNECT_TIMEOUT_MS, 4 * this.tookMs));
  }
}
