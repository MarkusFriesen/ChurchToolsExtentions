// The numbers of the page turns (see connection.ts), as one device knows them.

import { MAX_SEQ_STEP } from "@/lib/liveTypes";

/**
 * How far ahead of the server a directly connected device may be. Less than what the server takes, so that it still
 * takes the next page turns of this device.
 */
const MAX_AHEAD = MAX_SEQ_STEP / 2;

export class TurnNumbers {
  /** The highest one seen so far. */
  highest = 0;
  private atServer = 0;

  /** For a page turn of this device. */
  next(): number {
    return ++this.highest;
  }

  /** The server has named it, or taken it. */
  fromServer(seq = 0): void {
    this.atServer = Math.max(this.atServer, seq);
    this.highest = Math.max(this.highest, seq);
  }

  /** Another device has sent it directly; false for one that cannot be real. */
  fromDevice(seq: number): boolean {
    if (seq > this.atServer + MAX_AHEAD) return false;
    this.highest = Math.max(this.highest, seq);
    return true;
  }
}
