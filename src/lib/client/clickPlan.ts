// Which section of the click track the sheet has to show when: made from the cues of ClickTrack (LiveCue) and followed
// by the clock alone, so that the pages also turn while no cue gets here. Pure functions. All times are on the clock of
// the server that sent the cue (liveSync/serverClock.ts): what the device knows about that clock gets better with the
// messages, and so do the times of all sections to come. useClickCues does the scrolling.

import { NO_ORDER, orderCue, QUIET_MS, type RunOrder } from "@/lib/clickRuns";
import type { CueSection, LiveCue, PlayedSection, StreamedCue } from "@/lib/pageCue";

/** The scrolling is over a second before the first click of the section; the rest is for the cue's way to here. */
const READY_BEFORE_MS = 1000 + 100;
export const SCROLL_MS = 600;
/** So long before its first click a section starts to move the sheet. */
export const TURN_BEFORE_MS = READY_BEFORE_MS + SCROLL_MS;
/** Songs are not opened faster than this. */
export const START_GAP_MS = 800;
/** So often it is looked whether this person's hand is off the sheet. */
export const RETRY_MS = 200;

/** A section to come; `at`: its first click. */
interface Turn { section: PlayedSection; at: number }

export interface ClickRun extends RunOrder {
  /** The song that is played; null: the click does not run. */
  song: Pick<LiveCue, "songId" | "arrangementId" | "position"> | null;
  /** The sections of the song; null while the cue that names them has not come. */
  sections: readonly CueSection[] | null;
  /** The song was opened, or this person did not want it. */
  opened: boolean;
  /** The section that sounds; null during the count-in. */
  now: PlayedSection | null;
  /** The sections to come, in the order they will sound. */
  turns: readonly Turn[];
  /** `now` and the first of `turns` have moved the sheet already (or did not need to): each does so once at most. */
  nowDone: boolean;
  nextDone: boolean;
  /** When the latest cue was sent. */
  cueAt: number;
}

export const NO_CLICK: ClickRun = {
  ...NO_ORDER,
  song: null, sections: null, opened: false, now: null, turns: [], nowDone: false, nextDone: false, cueAt: 0,
};

/** The song has no sections in its click track: it is opened, and nothing turns its pages. */
export const isByHand = ({ sections, now, turns }: ClickRun): boolean =>
  sections?.length === 0 && !now && !turns.length;

/** The run as it is at `at`: the latest section whose time has come sounds. */
function goOn(run: ClickRun, at: number): ClickRun {
  const started = run.turns.filter((t) => t.at <= at).length;
  if (!started) return run;
  return {
    ...run,
    now: run.turns[started - 1].section,
    turns: run.turns.slice(started),
    nowDone: started === 1 && run.nextDone,
    nextDone: false,
  };
}

/** The song goes on in another way or at other times: which of its sections have moved the sheet already? */
function carryOver(before: ClickRun, run: ClickRun, at: number): ClickRun {
  const now = run.now?.index;
  const [turn] = run.turns;
  const next = turn?.section.index;
  const wasNow = before.now?.index;
  const wasNext = before.turns[0]?.section.index;
  return {
    ...run,
    nowDone: now !== undefined && ((now === wasNow && before.nowDone) || (now === wasNext && before.nextDone)),
    nextDone: next !== undefined && ((next === wasNext && before.nextDone)
      // this device was a little ahead of the click; not a section that is played again, or that is still far away
      || (next === wasNow && before.nowDone && next !== now && turn.at - TURN_BEFORE_MS <= at)),
  };
}

/**
 * The run after a cue that was sent at `sentAt`; null if the cue came late: a newer one was there already, or its run
 * is over. The plan of the cue takes the place of the one before, completely.
 *
 * After connecting again the server repeats its latest cue, brought up to date (`replay`). That one counts even if it
 * is the one this device has: it says where the click is by the server. If nothing has changed, the plan stays the
 * same and no section moves the sheet again. If this device has a newer one, the repeated one came late, too.
 *
 * `beforeAt`: this moment on the clock of the run before; another one if the server has restarted since.
 */
export function takeCue(
  before: ClickRun, cue: StreamedCue, sentAt: number, at: number, beforeAt = at,
): ClickRun | null {
  const { songId, arrangementId, position, now, next, ahead = [] } = cue;
  const taken = orderCue(before, cue);
  if (!taken) return null;
  if (!taken.leads) return { ...before, ...taken.order };
  const sameRun = cue.play === before.play;
  const head: ClickRun = {
    ...NO_CLICK,
    ...taken.order,
    sections: (sameRun ? before.sections : null) ?? cue.sections ?? null,
    opened: sameRun && before.opened,
  };
  if (cue.stop) return head;
  const run = goOn({
    ...head,
    song: { songId, arrangementId, position },
    now: now ?? null,
    turns: (next ? [next, ...ahead] : []).map(({ inMs, ...section }) => ({ section, at: sentAt + inMs })),
    cueAt: sentAt,
  }, at);
  return sameRun ? carryOver(goOn(before, beforeAt), run, at) : run;
}

/**
 * How long to wait (ms) before the song is opened, once per run; null: it was, or it is not known yet that it starts.
 * `openedAt`: when a song was last opened, on the same clock as `now`.
 */
export const waitToOpen = (run: ClickRun, openedAt: number, now: number): number | null =>
  (run.song && run.sections && !run.opened ? Math.max(0, openedAt + START_GAP_MS - now) : null);

/**
 * Whether the click may move the sheet. `busy`: this person has a hand on it. What comes next waits for them; what
 * sounds already does not move the sheet any more. `away`: another song is on the screen. Nothing counts as shown, so
 * the section that sounds then is shown when they are back.
 */
export type Sheet = "free" | "busy" | "away";

export interface Step {
  run: ClickRun;
  /** The section that moves the sheet now. */
  show: PlayedSection | null;
  /** When to ask again; null: only after the next cue. */
  wakeAt: number | null;
}

/** The run as it is at `at`; over if the plan has run out and nothing was heard for long. */
export function runAt(before: ClickRun, at: number): ClickRun {
  const run = goOn(before, at);
  return run.song && !run.turns.length && at >= run.cueAt + QUIET_MS ? { ...run, song: null, now: null } : run;
}

/** What to do at `at`. Sections whose time has passed since the last step are skipped. */
export function nextStep(before: ClickRun, at: number, sheet: Sheet = "free"): Step {
  const run = runAt(before, at);
  if (!run.song) return { run, show: null, wakeAt: null };
  const next = run.turns[0];
  const turnAt = next ? next.at - TURN_BEFORE_MS : Infinity;
  if (sheet === "away") {
    return { run, show: null, wakeAt: next ? (turnAt > at ? turnAt : next.at) : run.cueAt + QUIET_MS };
  }
  if (next && turnAt <= at) {
    if (sheet === "busy" && !run.nextDone) return { run, show: null, wakeAt: Math.min(next.at, at + RETRY_MS) };
    return { run: { ...run, nextDone: true }, show: run.nextDone ? null : next.section, wakeAt: next.at };
  }
  return {
    run: { ...run, nowDone: true },
    // it was scrolled to before it started, unless that cue did not get here
    show: run.nowDone || sheet === "busy" ? null : run.now,
    wakeAt: next ? turnAt : run.cueAt + QUIET_MS,
  };
}

/** Page sync was switched off: the plan is dropped, the next cue makes a new one. */
export const forgetPlan = (run: ClickRun): ClickRun =>
  ({ ...run, song: null, now: null, turns: [], nowDone: false, nextDone: false });
