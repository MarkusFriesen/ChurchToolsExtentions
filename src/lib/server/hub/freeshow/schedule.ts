// Decides what a cue means for the slides: which section to show now, which one later. A pure function; the same rules
// as on the devices (src/hooks/live/useClickCues.ts).

import { NO_ORDER, orderCue, type RunOrder } from '@/lib/clickRuns';
import { startsByHand, type PlayedSection, type StreamedCue } from '@/lib/pageCue';

export interface Run extends RunOrder {
  /** Section that sounds, by its place in the track. */
  now: number;
  /** Upcoming section whose slide is there already. */
  shown: number;
}

export const NO_RUN: Run = { ...NO_ORDER, now: -1, shown: -1 };

export interface Step {
  run: Run;
  /** Show this section at once. `opens`: the song starts with it, wherever its slides were left before. */
  show?: { section: PlayedSection; opens: boolean };
  /** Show the next section in `inMs`. */
  later?: { section: PlayedSection; inMs: number; opens: boolean };
  /** A song without sections starts: show its first slide. Nothing is planned after it. */
  first?: true;
  /** The cue is not about the run that leads: what is planned stays. Otherwise it is off with every step. */
  keep?: true;
  /** The click has stopped: the slide stays as it is. */
  stop?: true;
}

/** What to do after `cue`; null if it came late. `leadMs`: so long before its first click a section is shown. */
export function nextStep(before: Run, cue: StreamedCue, leadMs: number): Step | null {
  const { now, next } = cue;
  const taken = orderCue(before, cue);
  if (!taken) return null;
  if (!taken.leads) return { run: { ...before, ...taken.order }, keep: true };
  const newRun = cue.play !== before.play;
  const run: Run = { ...(newRun ? NO_RUN : before), ...taken.order };
  if (cue.stop) return { run, stop: true };
  if (newRun && startsByHand(cue)) return { run, first: true };

  const step: Step = { run };
  const opens = newRun && cue.start === true;
  const wait = next ? next.inMs - leadMs : Infinity;
  if (now && now.index !== run.now) {
    // its slide is there since before it started, unless that cue did not get here; too late when the next one is due
    if (run.shown !== now.index && wait > 0) step.show = { section: now, opens };
    run.now = now.index;
    run.shown = -1;
  }
  if (!next) {
    run.shown = -1;
  } else if (newRun && !now) {
    step.show = { section: next, opens };
    run.shown = next.index;
  } else if (run.shown !== next.index) {
    run.shown = -1;
    step.later = { section: next, inMs: Math.max(0, wait), opens: opens && !step.show };
  }
  return step;
}
