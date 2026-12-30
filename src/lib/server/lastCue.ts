// The last cue of a room (cueMemory.ts), for a device that connects while a song is playing, or again after it has lost
// the connection: without it, the device would not know where the click is until the next section starts, nor that the
// click has stopped meanwhile.

import { NO_ORDER, orderCue, QUIET_MS, type RunOrder } from '@/lib/clickRuns';
import type { CueSection, PlayedSection, StreamedCue } from '@/lib/pageCue';

export interface LastCue {
  /** The latest cue of the run that leads. */
  cue: StreamedCue;
  order: RunOrder;
  /** The sections of the song; null while the cue that names them has not arrived. */
  sections: CueSection[] | null;
  /** When it arrived; not the time of day, which may be set while the app runs. */
  at: number;
}

/** A planned section once it sounds. */
const played = ({ kind, n, index }: PlayedSection): PlayedSection =>
  ({ kind, ...(n !== undefined && { n }), index });

/**
 * What to remember after `cue`; `last` itself if the cue came late (orderCue). That the click has stopped is
 * remembered, too: a device may have missed it. A late cue still tells the sections if they were missing.
 */
export function rememberCue(last: LastCue | null, cue: StreamedCue, at = performance.now()): LastCue {
  const taken = orderCue(last?.order ?? NO_ORDER, cue);
  const sameRun = last?.cue.play === cue.play;
  if (last && !taken) {
    return sameRun && cue.sections && !last.sections && !last.cue.stop ? { ...last, sections: cue.sections } : last;
  }
  if (last && taken && !taken.leads) return { ...last, order: taken.order };
  const sections = cue.sections ?? (last && sameRun ? last.sections : null);
  return { cue, order: taken?.order ?? NO_ORDER, sections, at };
}

/**
 * The remembered cue as it is now: the click has gone on by its plan, so of the sections that have started meanwhile
 * the latest is `now`, and the ones to come are that much nearer. When the plan has run out, its last section stays.
 * It is a `start` again, so a device that missed the first cue opens the song.
 *
 * Null once the click is over by the rule of the devices (nextStep in clickPlan.ts): no cue for QUIET_MS and no section
 * to come. So it is repeated as long as its plan goes, however old it is, or as long as cues keep arriving.
 */
export function replayCue(last: LastCue | null, at = performance.now()): StreamedCue | null {
  if (!last) return null;
  const mark = { replay: true, sentAt: Math.round(at) } as const;
  if (last.cue.stop) return { ...last.cue, ...mark };
  const elapsed = Math.round(at - last.at);
  const { next, ahead = [], now: before, ...cue } = last.cue;
  const plan = (next ? [next, ...ahead] : []).map((s) => ({ ...s, inMs: s.inMs - elapsed }));
  const started = plan.filter((s) => s.inMs <= 0);
  const [upcoming, ...rest] = plan.slice(started.length);
  if (!upcoming && elapsed >= QUIET_MS) return null;
  const now = started.length ? played(started[started.length - 1]) : before;
  return {
    ...cue, ...mark, start: true, sections: last.sections ?? [],
    ...(now && { now }), ...(upcoming && { next: upcoming }), ...(rest.length > 0 && { ahead: rest }),
  };
}
