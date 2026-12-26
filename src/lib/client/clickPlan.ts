// Which section of the click track the sheet has to show when: made from the cues of ClickTrack (LiveCue) and followed
// by the clock alone, so that the pages also turn while no cue gets here. Pure functions; `at` is a time on the
// device's steady clock (steadyClock.ts). useClickCues does the scrolling.

import type { LiveCue, PlayedSection, StreamedCue } from "@/lib/liveTypes";

/** The scrolling is over a second before the first click of the section; the rest is for the cue's way to here. */
const READY_BEFORE_MS = 1000 + 100;
export const SCROLL_MS = 600;
/** So long before its first click a section starts to move the sheet. */
export const TURN_BEFORE_MS = READY_BEFORE_MS + SCROLL_MS;
/** Runs of the click that are over; what still arrives from them is dropped. */
const REMEMBERED_RUNS = 20;
/** As on the server (lastCue.ts): a click that has said nothing for this long, and has no plan left, is over. */
const QUIET_MS = 10 * 60_000;

/** A section to come; `at`: its first click. */
interface Turn { section: PlayedSection; at: number }

export interface ClickRun {
  /** The run of the click that leads, and its latest cue. */
  play: string;
  seq: number;
  over: readonly string[];
  /** The song that is played; null: the click does not run. */
  song: Pick<LiveCue, "songId" | "arrangementId" | "position"> | null;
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
  play: "", seq: 0, over: [], song: null, now: null, turns: [], nowDone: false, nextDone: false, cueAt: 0,
};

const overWith = (over: readonly string[], play: string) => (play ? [...over, play].slice(-REMEMBERED_RUNS) : over);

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
 */
export function takeCue(before: ClickRun, cue: StreamedCue, sentAt: number, at: number): ClickRun | null {
  const { play, seq, songId, arrangementId, position, now, next, ahead = [] } = cue;
  const sameRun = play === before.play;
  if (sameRun) {
    if (cue.replay ? seq < before.seq : seq <= before.seq) return null;
  } else {
    if (before.over.includes(play)) return null;
    // the end of a run that does not lead; repeated by the server it means that no other one runs
    if (cue.stop && !cue.replay) return { ...before, over: overWith(before.over, play) };
  }
  const head = { ...NO_CLICK, play, seq, over: sameRun ? before.over : overWith(before.over, before.play) };
  if (cue.stop) return head;
  const run = goOn({
    ...head,
    song: { songId, arrangementId, position },
    now: now ?? null,
    turns: (next ? [next, ...ahead] : []).map(({ inMs, ...section }) => ({ section, at: sentAt + inMs })),
    cueAt: sentAt,
  }, at);
  return sameRun ? carryOver(goOn(before, at), run, at) : run;
}

export interface Step {
  run: ClickRun;
  /** The section that moves the sheet now. */
  show: PlayedSection | null;
  /** When to ask again; null: only after the next cue. */
  wakeAt: number | null;
}

/** What to do at `at`. Sections whose time has passed since the last step are skipped. */
export function nextStep(before: ClickRun, at: number): Step {
  const run = goOn(before, at);
  if (!run.song) return { run, show: null, wakeAt: null };
  const next = run.turns[0];
  if (!next && at >= run.cueAt + QUIET_MS) return { run: { ...run, song: null, now: null }, show: null, wakeAt: null };
  const turnAt = next ? next.at - TURN_BEFORE_MS : Infinity;
  if (next && turnAt <= at) {
    return { run: { ...run, nextDone: true }, show: run.nextDone ? null : next.section, wakeAt: next.at };
  }
  return {
    run: { ...run, nowDone: true },
    // it was scrolled to before it started, unless that cue did not get here
    show: run.nowDone ? null : run.now,
    wakeAt: next ? turnAt : run.cueAt + QUIET_MS,
  };
}

/** Page sync was switched off: the plan is dropped, the next cue makes a new one. */
export const forgetPlan = ({ play, seq, over }: ClickRun): ClickRun => ({ ...NO_CLICK, play, seq, over });
