// When the server sent a message, on this device's clock. In a weak Wi-Fi a message can be stuck for seconds and then
// arrive in the same stream; "in 5 seconds" counts from when it was sent, not from when it arrived. The server writes
// its own clock into its messages. The clocks differ by a fixed amount plus the way of the message, so the quickest of
// the last messages tells the difference best.

/** So many messages count: about a minute of pings, in which two clocks do not drift apart. */
const REMEMBERED = 30;
/** No message takes this long, as the stream is given up before: the server has restarted, or a clock stood still. */
const OTHER_CLOCK_MS = 60_000;

export class ServerClock {
  private differences: number[] = [];

  /** Takes the server's time in a message that arrived at `at`. Returns when it was sent, never later than `at`. */
  heard(sentAt: number, at: number): number {
    const difference = at - sentAt;
    if (this.differences.some((d) => Math.abs(d - difference) > OTHER_CLOCK_MS)) this.differences = [];
    this.differences = [...this.differences, difference].slice(-REMEMBERED);
    return sentAt + Math.min(...this.differences);
  }
}
