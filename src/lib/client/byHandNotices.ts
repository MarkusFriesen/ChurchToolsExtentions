import type { ByHandSong } from "@/lib/liveTypes";

/**
 * Which songs the hub page raises a notification for: each start once. Not for what plays already when the page opens,
 * nor when the server repeats itself after a lost connection.
 */
export class ByHandNotices {
  /** The last song heard of; undefined: nothing was heard yet. */
  private last: string | null | undefined;

  /** What the server says now. True: this song has just started. */
  isNew(song: ByHandSong | null): boolean {
    const first = this.last === undefined;
    const isNew = song !== null && !first && song.play !== this.last;
    if (song || first) this.last = song?.play ?? null;
    return isNew;
  }
}
