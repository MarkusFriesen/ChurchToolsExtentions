// Which run of the click leads, and which cues came too late. The server's memory (server/lastCue.ts), the devices
// (client/clickPlan.ts) and the slides (server/hub/freeshow/schedule.ts) go by the same rules, so that they agree.
// Pure functions.

import type { StreamedCue } from '@/lib/liveTypes';

/** Runs that are over; more are forgotten. */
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
  /** Runs whose cues do not count any more. */
  over: readonly string[];
}

export const NO_ORDER: RunOrder = { play: '', seq: 0, lost: false, over: [] };

const add = (over: readonly string[], play: string) =>
  (play && !over.includes(play) ? [...over, play].slice(-REMEMBERED_RUNS) : over);

/**
 * The order after a cue; null if the cue does not count. `leads`: it is about the run that leads (now); otherwise only
 * another run has ended.
 *
 * A run is over once it has stopped, or once another one has taken its place: ClickTrack names each run anew, so
 * neither comes back. With two senders at the same time the one that started last leads, and the other one stays out
 * instead of the two taking turns. A run nobody has heard of counts as new, even without its first cue, which can get
 * lost.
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
  } else if (cue.stop && !cue.replay && before.play) {
    // the end of a run that does not lead; repeated by the server it means that no other one runs
    return lost ? null : { order: { ...before, over: add(before.over, play) }, leads: false };
  }
  let over = sameRun ? before.over : add(before.over, before.play);
  if (cue.stop && !lost) over = add(over, play);
  return { order: { play, seq, lost, over }, leads: true };
}
