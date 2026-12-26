// The last cue of a room (liveSync.ts), for a device that connects while a song is playing, or again after it has lost
// the connection: without it, the device would not know where the click is until the next section starts, nor that the
// click has stopped meanwhile.

import type { CueSection, LiveCue, PlayedSection, StreamedCue } from '@/lib/liveTypes';

/** A click that has sent nothing for this long is over, even if its stop never got here. */
const MAX_AGE_MS = 10 * 60_000;

export interface LastCue {
  cue: LiveCue;
  /** The sections of the song; only the first cue of a run has them. */
  sections: CueSection[];
  /** When it arrived; not the time of day, which may be set while the app runs. */
  at: number;
}

/** A planned section once it sounds. */
const played = ({ kind, n, index }: PlayedSection): PlayedSection =>
  ({ kind, ...(n !== undefined && { n }), index });

/** What to remember after `cue`. That the click has stopped, too: a device may have missed it. */
export function rememberCue(last: LastCue | null, cue: LiveCue, at = performance.now()): LastCue {
  const sameRun = last?.cue.play === cue.play;
  // an earlier cue of the run that came late, or the end of a run that is not the last one any more
  if (last && (sameRun ? cue.seq <= last.cue.seq : cue.stop)) return last;
  return { cue, sections: cue.sections ?? (sameRun ? last.sections : []), at };
}

/**
 * The remembered cue as it is now: the click has gone on by its plan, so of the sections that have started meanwhile
 * the latest is `now`, and the ones to come are that much nearer. When the plan has run out, its last section stays.
 * It is a `start` again, so a device that missed the first cue opens the song.
 */
export function replayCue(last: LastCue | null, at = performance.now()): StreamedCue | null {
  if (!last) return null;
  const mark = { replay: true, sentAt: Math.round(at) } as const;
  if (last.cue.stop) return { ...last.cue, ...mark };
  const elapsed = Math.round(at - last.at);
  if (elapsed > MAX_AGE_MS) return null;
  const { next, ahead = [], now: before, ...cue } = last.cue;
  const plan = (next ? [next, ...ahead] : []).map((s) => ({ ...s, inMs: s.inMs - elapsed }));
  const started = plan.filter((s) => s.inMs <= 0);
  const [upcoming, ...rest] = plan.slice(started.length);
  const now = started.length ? played(started[started.length - 1]) : before;
  return {
    ...cue, ...mark, start: true, sections: last.sections,
    ...(now && { now }), ...(upcoming && { next: upcoming }), ...(rest.length > 0 && { ahead: rest }),
  };
}
