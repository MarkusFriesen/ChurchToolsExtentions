// Which run of the click counts, and which cues came too late. The server's memory (server/lastCue.ts), the devices
// (client/clickPlan.ts) and the slides (server/hub/freeshow/schedule.ts) go by the same rules, so that they agree.
// Whose cues get this far at all is decided before, on the server (server/cueLead.ts). Pure functions.

import type { StreamedCue } from '@/lib/pageCue';

/** Runs that are over or were replaced; more are forgotten. */
const REMEMBERED_RUNS = 20;

/**
 * A click that has said nothing for this long, and has no section to come in its plan, is over, even if its stop never
 * got here. The server then stops repeating its cue, and the devices end the run.
 */
export const QUIET_MS = 10 * 60_000;

export interface RunOrder {
  /** The run that leads, and its latest cue. */
  play: string;
  seq: number;
  /** That cue was a stop the server made up, as nothing came from the click any more: the run may go on. */
  lost: boolean;
  /** Runs that have stopped: their cues do not count any more. */
  over: readonly string[];
  /** Runs that another one replaced: they do not push it aside in turn, but may go on when it has stopped. */
  replaced: readonly string[];
}

export const NO_ORDER: RunOrder = { play: '', seq: 0, lost: false, over: [], replaced: [] };

/** `runs` with `run` as the latest of them. */
export const rememberRun = (runs: readonly string[], run: string): string[] =>
  [...runs.filter((r) => r !== run), run].slice(-REMEMBERED_RUNS);

/** A run leads and has not stopped. */
export const isRunning = ({ play, lost, over }: RunOrder) => play !== '' && !lost && !over.includes(play);

/**
 * The order after a cue; null if the cue does not count. `leads`: it is about the run that leads (now); otherwise only
 * another run has ended.
 *
 * With two senders at the same time the run that started last leads, and the other one stays out instead of the two
 * taking turns; it may go on once the leading one has stopped. What the server repeats (`replay`) is how things are, so
 * it counts in any case. A run nobody has heard of counts as new, even without its first cue, which can get lost.
 */
export function orderCue(
  before: RunOrder, cue: Pick<StreamedCue, 'play' | 'seq' | 'stop' | 'lost' | 'replay'>,
): { order: RunOrder; leads: boolean } | null {
  const { play, seq } = cue;
  if (before.over.includes(play)) return null;
  const lost = cue.lost === true;
  const sameRun = play === before.play;
  if (sameRun) {
    // the click does not know the number of a made-up stop and may use it itself
    const equalCounts = cue.replay || (before.lost && !lost);
    if (equalCounts ? seq < before.seq : seq <= before.seq) return null;
  } else if (!cue.replay) {
    if (isRunning(before) && before.replaced.includes(play)) return null;
    // the end of a run that does not lead; repeated by the server it means that no other one runs
    if (cue.stop && before.play) {
      return lost ? null : { order: { ...before, over: rememberRun(before.over, play) }, leads: false };
    }
  }
  const over = cue.stop && !lost ? rememberRun(before.over, play) : before.over;
  const replaces = !sameRun && before.play !== '';
  const replaced = replaces ? rememberRun(before.replaced, before.play) : before.replaced;
  return { order: { play, seq, lost, over, replaced }, leads: true };
}
