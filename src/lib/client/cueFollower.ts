// What a device makes of the cues of the click track (useClickCues): which of them are news, whether a song has to be
// opened, and which section is due when. Plain state: no DOM, no timers, the time (ms, any steady clock) is passed in.
//
// The server lets one run of the click through at a time and in order (src/lib/server/cueLead.ts). What matters for
// the peace of this device is checked here again, so that it does not depend on the server alone.

import type { CueSection, LiveCue, PlayedSection } from "@/lib/pageCue";

/** How long the sheet scrolls to a section. */
export const SCROLL_MS = 600;
/** The scrolling is over a second before the first click of the section; the rest is for the cue's way to here. */
const READY_BEFORE_MS = 1000 + 100;
/** Songs are not opened faster than this. The server keeps 1 s between them, which the network may shorten a bit. */
const START_GAP_MS = 800;
/**
 * A run that says nothing for this long no longer keeps out the one it replaced. A bit less than on the server, which
 * decides.
 */
const SILENT_MS = 25_000;
/** Runs of the click that are over or were replaced; what still arrives from them is dropped. */
const REMEMBERED_RUNS = 20;

interface Run {
  /** The latest cue, and when it came. */
  cue: LiveCue;
  at: number;
  /** The sections of the song; null while the cue that names them has not come. */
  sections: CueSection[] | null;
  /** The song was opened, or this person did not want it. */
  opened: boolean;
  /** Section that sounds, once it was dealt with, by its place in the track. */
  now: number;
  /** Upcoming section that has moved the sheet already (or did not need to). */
  shown: number;
}

/** What to do for the sections. */
export interface CueStep {
  /** To be scrolled to now, and the milliseconds until its first click (0: it sounds). */
  show?: { section: PlayedSection; startsIn: number };
  /** Milliseconds until there is something to do again, if no cue comes before. */
  wait?: number;
}

const remember = (plays: string[], play: string) => [...plays.filter((p) => p !== play), play].slice(-REMEMBERED_RUNS);

export class CueFollower {
  private run: Run | null = null;
  private over: string[] = [];
  private replaced: string[] = [];
  private openedAt = -Infinity;

  /** The latest cue of the run that leads; null: the click does not run. */
  get cue(): LiveCue | null {
    return this.run?.cue ?? null;
  }

  /** Takes in a cue. False for one that is no news: it came late, or its run is over. */
  take(cue: LiveCue, at: number): boolean {
    if (this.over.includes(cue.play)) return false;
    if (cue.stop) {
      this.over = remember(this.over, cue.play);
      if (this.run?.cue.play !== cue.play) return false;
      this.run = null;
      return true;
    }
    const { run } = this;
    if (run?.cue.play !== cue.play) return this.begin(cue, at);
    // the cue that names the sections may come after others of its run; the server then sends it with the latest number
    const naming = !!cue.sections && !run.sections;
    if (cue.seq < run.cue.seq || (cue.seq === run.cue.seq && !naming)) return false;
    run.cue = cue;
    run.at = at;
    run.sections ??= cue.sections ?? null;
    if (cue.now && cue.now.index !== run.now && cue.now.index === run.shown) this.done(cue.now);
    if (cue.next?.index !== run.shown) run.shown = -1;
    return true;
  }

  private begin(cue: LiveCue, at: number): boolean {
    const { run } = this;
    if (run) {
      if (this.replaced.includes(cue.play) && at - run.at < SILENT_MS) return false;
      this.replaced = remember(this.replaced, run.cue.play);
    }
    this.run = { cue, at, sections: cue.sections ?? null, opened: false, now: -1, shown: -1 };
    return true;
  }

  /** The sections of a song that has to be opened now; null: it was opened, or it is too early to. */
  toOpen(at: number): CueSection[] | null {
    const { run } = this;
    return run && !run.opened && at - this.openedAt >= START_GAP_MS ? run.sections : null;
  }

  opened(at: number): void {
    if (this.run) this.run.opened = true;
    this.openedAt = at;
  }

  /** What there is to do for the sections now. A section stays due until it is done(). */
  step(at: number): CueStep {
    const { run } = this;
    if (!run) return {};
    const { now, next } = run.cue;
    const startsIn = next ? next.inMs - (at - run.at) : Infinity;
    const wait = startsIn - READY_BEFORE_MS - SCROLL_MS;
    // it was scrolled to before it started, unless that cue did not get here; too late when the next one is due
    if (now && now.index !== run.now && wait > 0) return { show: { section: now, startsIn: 0 } };
    if (!next || run.shown === next.index) return {};
    return wait > 0 ? { wait } : { show: { section: next, startsIn } };
  }

  /** The section (from step) has moved the sheet, or did not need to: it does not again. */
  done(section: PlayedSection): void {
    const { run } = this;
    if (!run) return;
    // not by the index: a tap can start the section that sounds once more
    if (section === run.cue.now) {
      run.now = section.index;
      run.shown = -1;
    } else {
      run.shown = section.index;
    }
  }
}
