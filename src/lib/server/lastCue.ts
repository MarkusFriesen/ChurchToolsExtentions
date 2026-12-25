// The last cue of a room (liveSync.ts), for a device that connects while a song is playing: without it, the device
// would show nothing of the click track until the next section starts.

import type { CueSection, LiveCue } from '@/lib/liveTypes';

/** A click that has sent nothing for this long is over, even if its stop never got here. */
const MAX_AGE_MS = 10 * 60_000;

export interface LastCue {
  cue: LiveCue;
  /** The sections of the song; only the first cue of a run has them. */
  sections: CueSection[];
  /** When it arrived; not the time of day, which may be set while the app runs. */
  at: number;
}

/** What to remember after `cue`; null once the click has stopped. */
export function rememberCue(last: LastCue | null, cue: LiveCue, at = performance.now()): LastCue | null {
  const sameRun = last?.cue.play === cue.play;
  // an earlier cue of the run that came late, or the end of a run that is not the last one any more
  if (last && (sameRun ? cue.seq <= last.cue.seq : cue.stop)) return last;
  if (cue.stop) return null;
  return { cue, sections: cue.sections ?? (sameRun ? last.sections : []), at };
}

/**
 * The remembered cue as it is now: the time until the next section has gone on, and a section that has started
 * meanwhile is not announced any more. It is a `start` again, so a device that missed the first cue opens the song.
 */
export function replayCue(last: LastCue | null, at = performance.now()): LiveCue | null {
  if (!last) return null;
  const elapsed = Math.round(at - last.at);
  if (elapsed > MAX_AGE_MS) return null;
  const { next, ...cue } = last.cue;
  const replayed: LiveCue = { ...cue, start: true, sections: last.sections };
  if (next && next.inMs > elapsed) replayed.next = { ...next, inMs: next.inMs - elapsed };
  return replayed;
}
