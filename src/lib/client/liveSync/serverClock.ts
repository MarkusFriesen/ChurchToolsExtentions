// What time it is on the server's steady clock. In a weak Wi-Fi a message can be stuck for seconds and then arrive in
// the same stream; "in 5 seconds" counts from when it was sent, not from when it arrived. The server writes its own
// clock into its messages. The clocks differ by a fixed amount plus the way of the message, so the quickest of the last
// messages tells the difference best.
//
// What has to happen when is therefore kept on the server's clock, and turned into a wait only when it is waited for:
// the difference may be known better by then.

/** So many messages count: about a minute of pings, in which two clocks do not drift apart. */
const REMEMBERED = 30;
/** No message takes this long, as the stream is given up before: one of the clocks stood still. */
const OTHER_CLOCK_MS = 60_000;

/** The clock of one process of the server. As long as nothing was heard of it, it is the device's own. */
export class ServerClock {
  private differences: number[] = [];
  private offset = 0;

  /** Takes the server's time in a message that arrived at `at`. True if the time on its clock is another one now. */
  heard(sentAt: number, at: number): boolean {
    const difference = at - sentAt;
    if (this.differences.some((d) => Math.abs(d - difference) > OTHER_CLOCK_MS)) this.differences = [];
    this.differences = [...this.differences, difference].slice(-REMEMBERED);
    const before = this.offset;
    this.offset = Math.min(...this.differences);
    return this.offset !== before;
  }

  /** The time on the server's clock when it is `at` on the device's. */
  at(at: number): number {
    return at - this.offset;
  }
}

/** The clock of the server as it runs now. After a restart it is another one; what is on the one before stays right. */
export class ServerClocks {
  current = new ServerClock();
  private boot = "";

  /** `boot` names the server's process. */
  hello(boot: string): void {
    if (boot !== this.boot) this.current = new ServerClock();
    this.boot = boot;
  }

  /**
   * When a message was sent that arrived at `at`, and on which clock. An older server does not tell: then it counts as
   * sent just now, on the device's own clock.
   */
  sent(sentAt: number | undefined, at: number): [sentAt: number, clock: ServerClock] {
    if (sentAt === undefined) return [at, new ServerClock()];
    this.current.heard(sentAt, at);
    return [sentAt, this.current];
  }
}
