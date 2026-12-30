"use client";

// Page cues from ClickTrack, the click-track app: which section the band plays now and which one starts in how many
// milliseconds (src/app/api/live/cue/[id]/route.ts). The section about to start is scrolled onto the screen in time,
// by the shortest way. Every device does that for itself; the others in the group are not told to follow.
//
// A cue also has the sections after the next one. The device follows that plan by its own clock (clickPlan.ts), so the
// pages go on turning while the connection is down. How the sheet scrolls is in useCueScroll.ts. Whoever has a hand on
// the sheet goes first: each section moves it once at most, and not while they scroll.

import { useCallback, useEffect, useRef, useState } from "react";
import { matchSection, missingSections } from "@/lib/chordpro/sectionNames";
import {
  forgetPlan, isByHand, nextStep, NO_CLICK, RETRY_MS, runAt, takeCue, waitToOpen, type ClickRun, type Sheet,
} from "@/lib/client/clickPlan";
import { extentsOf, shortestScroll } from "@/lib/client/cueScroll";
import { findSong } from "@/lib/client/liveSync/positions";
import { ServerClock } from "@/lib/client/liveSync/serverClock";
import { steadyNow } from "@/lib/client/liveSync/steadyClock";
import type { LiveSong } from "@/lib/liveTypes";
import type { CueSection, StreamedCue } from "@/lib/pageCue";
import { useCueScroll, type GroupScroll } from "./useCueScroll";
import type { SongSheet } from "./useSongKeys";
import type { SongStrip } from "./useSongStrip";

const NO_SECTIONS: never[] = [];

/** The click's sections that this chord sheet does not have ('all': not one is there). */
export interface CueMismatch { play: string; missing: "all" | CueSection[] }

interface Options {
  on: boolean;
  songs: LiveSong[];
  sheets: SongSheet[];
  strip: SongStrip;
  group: GroupScroll;
}

export function useClickCues({ on, songs, sheets, strip, group }: Options) {
  const { slotRefs, songIndexRef } = strip;
  const [mismatch, setMismatch] = useState<CueMismatch | null>(null);
  /** The click plays a song of this setlist and turns its pages. */
  const [running, setRunning] = useState(false);
  const scroll = useCueScroll(strip, group);
  const { stop } = scroll;
  const ref = useRef({
    run: NO_CLICK as ClickRun,
    /** The clock the times of `run` are on. */
    clock: new ServerClock(),
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    /** When a song was last opened, on the device's own clock. */
    openedAt: -Infinity,
    /** The song that was on the screen when a start had to wait for this person's hand. */
    waiting: null as { play: string; song: number } | null,
  });

  // the plan is followed for minutes: always with the songs and sheets as they are then
  const proceedRef = useRef(proceed);
  useEffect(() => { proceedRef.current = proceed; });

  useEffect(() => {
    const state = ref.current;
    if (!on) return;
    // a page in the background has no exact timers: when it comes back, the clock says where the click is
    const onVisible = () => proceedRef.current();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearTimeout(state.timer);
      state.run = forgetPlan(state.run);
      setRunning(false);
      stop();
    };
  }, [on, stop]);

  /** The parts of the song's sheet; none when it has no ChordPro file. */
  const partsOf = (i: number) =>
    (songs[i]?.chordProStatus === "ok" && sheets[i]?.prepared?.song.sections) || NO_SECTIONS;

  /** Where song i has to be scrolled to for a section when it is at `top`; null: nowhere. */
  function wayTo(i: number, section: CueSection, top?: number): number | null {
    const slot = slotRefs.current[i];
    if (!slot) return null;
    const height = slot.clientHeight;
    const screen = { top: top ?? slot.scrollTop, height, max: Math.max(0, slot.scrollHeight - height) };
    return shortestScroll(extentsOf(slot, matchSection(section, partsOf(i))), screen);
  }

  function show(i: number, section: CueSection) {
    stop();
    const top = wayTo(i, section);
    if (top !== null) scroll.scrollTo(i, top);
  }

  /**
   * A song starts: it comes onto the screen, at the section it starts with, or at its top if it has none. False: not
   * yet, this person has a hand on the sheet. If they go to another song in the meantime, that is where they want to
   * be.
   */
  function open(i: number, run: ClickRun): boolean {
    const { play, sections, now, turns } = run;
    const state = ref.current;
    const waiting = state.waiting?.play === play ? state.waiting : { play, song: songIndexRef.current };
    const elsewhere = i !== songIndexRef.current;
    if (elsewhere && waiting.song === songIndexRef.current && scroll.justMoved()) {
      state.waiting = waiting;
      return false;
    }
    state.waiting = null;
    state.openedAt = steadyNow();
    if (elsewhere && waiting.song !== songIndexRef.current) return true;
    const missing = missingSections(sections ?? NO_SECTIONS, partsOf(i));
    setMismatch(missing.length ? { play, missing } : null);
    const first = now ?? turns[0]?.section;
    if (elsewhere) scroll.scrollTo(i, (first && wayTo(i, first, 0)) ?? 0);
    else if (isByHand(run) && !scroll.justMoved()) scroll.scrollTo(i, 0);
    return true;
  }

  /** Opens the song that has started, if it is time. Returns when to ask again (ms from now); null: no need to. */
  function openDue(i: number): number | null {
    const state = ref.current;
    const wait = i < 0 ? null : waitToOpen(state.run, state.openedAt, steadyNow());
    if (wait !== 0) return wait;
    if (!open(i, state.run)) return RETRY_MS;
    state.run = { ...state.run, opened: true };
    return null;
  }

  /** Does what the plan says for this moment, and comes back when there is more to do. */
  function proceed() {
    const state = ref.current;
    clearTimeout(state.timer);
    const at = state.clock.at(steadyNow());
    state.run = runAt(state.run, at);
    const i = state.run.song ? findSong(songs, state.run.song) : -1;
    setRunning(i >= 0 && !isByHand(state.run));
    const openIn = openDue(i);
    // in the background a song is opened, but no page turned
    const hidden = document.visibilityState === "hidden";
    let wakeIn = openIn ?? Infinity;
    if (!hidden) {
      const sheet: Sheet = i < 0 || i !== songIndexRef.current ? "away" : scroll.inHand() ? "busy" : "free";
      const { run, show: section, wakeAt } = nextStep(state.run, at, sheet);
      state.run = run;
      if (section) show(i, section);
      if (wakeAt !== null) wakeIn = Math.min(wakeIn, wakeAt - at);
    }
    if (wakeIn < Infinity) state.timer = setTimeout(() => proceedRef.current(), Math.max(0, Math.ceil(wakeIn)));
  }

  /** A cue has arrived. `sentAt`: when the server sent it, on its `clock`. */
  function follow(cue: StreamedCue, sentAt: number, clock: ServerClock) {
    const state = ref.current;
    const now = steadyNow();
    const run = takeCue(state.run, cue, sentAt, clock.at(now), state.clock.at(now));
    if (!run) return;
    // the end of another run leaves the plan, and its times, as they are
    if (run.play === cue.play) state.clock = clock;
    state.run = run;
    proceed();
  }

  const dismissMismatch = useCallback(() => setMismatch(null), []);
  return { follow, clockChanged: proceed, stop, handOver: scroll.handOver, running, mismatch, dismissMismatch };
}
