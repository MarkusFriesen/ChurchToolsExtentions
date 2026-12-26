// The click of one room (liveSync.ts): passes its cues on, remembers the last one, and ends a run whose sender is gone.

import type { LiveCue, StreamedCue } from '@/lib/liveTypes';
import { rememberCue, replayCue, type LastCue } from './lastCue';

/** The sender has promised a cue within `aliveMs`; after so many times that it is gone, not just late. */
const MISSED = 3;

const lostStop = ({ songId, arrangementId, position, play, seq }: LiveCue): StreamedCue =>
  ({ songId, arrangementId, position, play, seq: seq + 1, stop: true, lost: true });

export class CueMemory {
  private last: LastCue | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  private readonly send: (cue: StreamedCue) => void;

  constructor(send: (cue: StreamedCue) => void) { this.send = send; }

  /**
   * Remembers a cue and sends it to the devices, unless it came late: a device that has just connected could not tell.
   * If the sender falls silent although it has promised more cues (`aliveMs`), the run stops as if it had said so;
   * `onLost` gets that stop, too.
   */
  take(cue: StreamedCue, onLost?: (stop: StreamedCue) => void): void {
    const before = this.last;
    const last = rememberCue(before, cue);
    this.last = last;
    // also a late cue shows that the sender is there
    if (cue.play === last.cue.play) this.watch(last.cue, onLost);
    if (last !== before) this.send({ ...cue, sentAt: Math.round(performance.now()) });
  }

  /** The last cue as it is now, for a device that has just connected. */
  replay(): StreamedCue | null {
    return replayCue(this.last);
  }

  private watch(cue: LiveCue, onLost?: (stop: StreamedCue) => void): void {
    clearTimeout(this.timer);
    if (cue.stop || !cue.aliveMs) return;
    this.timer = setTimeout(() => {
      const stop = lostStop(cue);
      this.take(stop);
      onLost?.(stop);
    }, MISSED * cue.aliveMs);
    this.timer.unref?.();
  }
}
