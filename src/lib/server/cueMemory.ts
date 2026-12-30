// What a room (cueRoom.ts) knows of its click: passes its cues on, remembers the last one, and ends a run whose sender
// is gone. It gets only the cues that count by cueLead.ts.

import type { LiveCue, StreamedCue } from '@/lib/pageCue';
import { silentAfter } from './cueLead';
import { rememberCue, replayCue, type LastCue } from './lastCue';

const lostStop = ({ songId, arrangementId, position, play, seq }: LiveCue): StreamedCue =>
  ({ songId, arrangementId, position, play, seq: seq + 1, stop: true, lost: true });

type OnLost = (stop: StreamedCue) => void;

export class CueMemory {
  private last: LastCue | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  private readonly send: (cue: StreamedCue) => void;

  constructor(send: (cue: StreamedCue) => void) { this.send = send; }

  /**
   * Remembers a cue and sends it to the devices, unless it came late: a device that has just connected could not tell.
   * Of a late one only the sections are of use, if they were missing so far.
   * If the sender falls silent although it has promised more cues (`aliveMs`), the run stops as if it had said so;
   * `onLost` gets that stop, too.
   */
  take(cue: StreamedCue, onLost?: OnLost): void {
    const before = this.last;
    const last = rememberCue(before, cue);
    this.last = last;
    // also a late cue shows that the sender is there
    if (cue.play === last.cue.play) this.watch(last.cue, onLost);
    if (last === before) return;
    const onlyNamed = last.order === before?.order;
    const told = onlyNamed ? this.replay() : { ...cue, sentAt: Math.round(performance.now()) };
    if (told) this.send(told);
  }

  /** Ends the run that leads, as its sender is gone and another one takes over. */
  giveUp(onLost?: OnLost): void {
    if (!this.last || this.last.cue.stop) return;
    const stop = lostStop(this.last.cue);
    this.take(stop);
    onLost?.(stop);
  }

  /** The last cue as it is now, for a device that has just connected. */
  replay(): StreamedCue | null {
    return replayCue(this.last);
  }

  /** Without a promise nothing is made up: the devices follow the plan to its end. */
  private watch(cue: LiveCue, onLost?: OnLost): void {
    clearTimeout(this.timer);
    if (cue.stop || !cue.aliveMs) return;
    this.timer = setTimeout(() => this.giveUp(onLost), silentAfter(cue));
    this.timer.unref?.();
  }
}
