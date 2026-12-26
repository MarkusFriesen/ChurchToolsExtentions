// Decides what a cue means for the slides: which section to show now, which one later. A pure function; the same rules
// as on the devices (src/hooks/live/useClickCues.ts).

import type { CueSection, LiveCue } from '@/lib/liveTypes';

/** Runs of the click that are over; what still arrives from them is dropped. */
const REMEMBERED_RUNS = 20;

export interface Run {
  /** The run of the click that leads, and its latest cue. */
  play: string;
  seq: number;
  over: readonly string[];
  /** Section that sounds, by its place in the track. */
  now: number;
  /** Upcoming section whose slide is there already. */
  shown: number;
}

export const NO_RUN: Run = { play: '', seq: 0, over: [], now: -1, shown: -1 };

export interface Step {
  run: Run;
  /** Show this section at once. `opens`: the song starts with it, wherever its slides were left before. */
  show?: { section: CueSection; opens: boolean };
  /** Show the next section in `inMs`. */
  later?: { section: CueSection; index: number; inMs: number; opens: boolean };
  /** The cue is not about the run that leads: what is planned stays. Otherwise it is off with every step. */
  keep?: true;
  /** The click has stopped: the slide stays as it is. */
  stop?: true;
}

const over = (run: Run, play: string) => (play ? [...run.over, play].slice(-REMEMBERED_RUNS) : run.over);

/** What to do after `cue`; null if it came late. `leadMs`: so long before its first click a section is shown. */
export function nextStep(before: Run, cue: LiveCue, leadMs: number): Step | null {
  const { play, seq, now, next } = cue;
  const newRun = play !== before.play;
  if (newRun ? before.over.includes(play) : seq <= before.seq) return null;
  // the end of a run that does not lead
  if (newRun && cue.stop) return { run: { ...before, over: over(before, play) }, keep: true };
  const run: Run = newRun ? { ...NO_RUN, play, seq, over: over(before, before.play) } : { ...before, seq };
  if (cue.stop) return { run, stop: true };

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
    step.later = { section: next, index: next.index, inMs: Math.max(0, wait), opens: opens && !step.show };
  }
  return step;
}
