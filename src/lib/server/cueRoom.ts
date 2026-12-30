// The click of one event (a room of liveSync.ts): who leads (cueLead.ts) in front of what is remembered and passed on
// (cueMemory.ts).

import type { LiveCue, StreamedCue } from '@/lib/pageCue';
import { admitCue, loseLead, newCueLead } from './cueLead';
import { CueMemory } from './cueMemory';

export class CueRoom {
  private readonly lead = newCueLead();
  private readonly memory: CueMemory;

  /** `send` tells the devices. */
  constructor(send: (cue: StreamedCue) => void) { this.memory = new CueMemory(send); }

  /**
   * A cue sent by the person `sender`. False if it does not count (admitCue): then nobody hears of it. `onLost` gets
   * the stop that ends the run when its sender has fallen silent; from then on somebody else can lead.
   */
  take(cue: LiveCue, sender: number, onLost?: (stop: StreamedCue) => void): boolean {
    const now = performance.now();
    const { lead: before } = this.lead;
    if (!admitCue(this.lead, cue, sender, now)) return false;
    // another run takes over from one that has fallen silent, whose plan the devices may still follow
    if (before && before.play !== cue.play && !cue.stop && now >= before.silentAt) this.memory.giveUp(onLost);
    this.memory.take(cue, (stop) => {
      loseLead(this.lead, stop.play);
      onLost?.(stop);
    });
    return true;
  }

  /** Where the click is now, or that it has stopped, for a device that has just connected. */
  replay(): StreamedCue | null {
    return this.memory.replay();
  }
}
