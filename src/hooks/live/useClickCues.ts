"use client";

// Page cues from ClickTrack, the click-track app: which section the band plays now and which one starts in how many
// milliseconds (src/app/api/live/cue/[id]/route.ts). The section about to start is scrolled onto the screen in time,
// by the shortest way. Every device does that for itself; the others in the group are not told to follow.
//
// Each section moves the sheet once at most: whoever scrolls away afterwards is left alone until the next one.
//
// A cue also has the sections after the next one. The device follows that plan by its own clock (clickPlan.ts), so the
// pages go on turning while the connection is down.

import { useCallback, useEffect, useRef, useState } from "react";
import { matchSection, missingSections } from "@/lib/chordpro/sectionNames";
import { forgetPlan, nextStep, NO_CLICK, SCROLL_MS, takeCue, type ClickRun } from "@/lib/client/clickPlan";
import { animateScroll, extentsOf, shortestScroll } from "@/lib/client/cueScroll";
import { findSong } from "@/lib/client/liveSync/positions";
import { ServerClock } from "@/lib/client/liveSync/serverClock";
import { steadyNow } from "@/lib/client/liveSync/steadyClock";
import type { CueSection, LiveSong, StreamedCue } from "@/lib/liveTypes";
import type { SongSheet } from "./useSongKeys";
import type { SongStrip } from "./useSongStrip";

/** The click's sections that this chord sheet does not have ('all': not one is there). */
export interface CueMismatch { play: string; missing: "all" | CueSection[] }

interface Options {
  on: boolean;
  songs: LiveSong[];
  sheets: SongSheet[];
  strip: SongStrip;
  /** Called before the sheet scrolls to `top` of song i; opens the song if another one is on the screen. */
  onScrollTo: (i: number, top: number) => void;
}

export function useClickCues({ on, songs, sheets, strip, onScrollTo }: Options) {
  const { slotRefs, songIndexRef, touchRef } = strip;
  const [mismatch, setMismatch] = useState<CueMismatch | null>(null);
  /** The click plays a song of this setlist. */
  const [running, setRunning] = useState(false);
  const ref = useRef({
    run: NO_CLICK as ClickRun,
    /** The clock the times of `run` are on. */
    clock: new ServerClock(),
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    stopScroll: null as (() => void) | null,
  });

  /** This person moves the sheet: a scroll that is running stops where it is. True if there was one. */
  const interrupt = useCallback((): boolean => {
    const { stopScroll } = ref.current;
    ref.current.stopScroll = null;
    stopScroll?.();
    return stopScroll !== null;
  }, []);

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
      interrupt();
    };
  }, [on, interrupt]);

  /** The parts of the song's sheet; none when it has no ChordPro file. */
  const partsOf = (i: number) => (songs[i]?.chordProStatus === "ok" && sheets[i]?.prepared?.song.sections) || [];

  /** Where song i has to be scrolled to for a section when it is at `top`; null: nowhere. */
  function wayTo(i: number, section: CueSection, top?: number): number | null {
    const slot = slotRefs.current[i];
    if (!slot) return null;
    const height = slot.clientHeight;
    const screen = { top: top ?? slot.scrollTop, height, max: Math.max(0, slot.scrollHeight - height) };
    return shortestScroll(extentsOf(slot, matchSection(section, partsOf(i))), screen);
  }

  function show(i: number, section: CueSection) {
    const slot = slotRefs.current[i];
    // another song was opened meanwhile, or a finger holds the sheet
    if (!slot || i !== songIndexRef.current || touchRef.current) return;
    interrupt();
    const top = wayTo(i, section);
    if (top === null) return;
    onScrollTo(i, top);
    ref.current.stopScroll = animateScroll(slot, top, SCROLL_MS, () => { ref.current.stopScroll = null; });
  }

  /** A song starts: it comes onto the screen, at the section it starts with. */
  function open(i: number, { play, sections = [] }: StreamedCue, { now, turns }: ClickRun) {
    const missing = missingSections(sections, partsOf(i));
    setMismatch(missing.length ? { play, missing } : null);
    if (i === songIndexRef.current) return;
    interrupt();
    const first = now ?? turns[0]?.section;
    onScrollTo(i, (first && wayTo(i, first, 0)) ?? 0);
  }

  /** Does what the plan says for this moment, and comes back when the next section is due. */
  function proceed() {
    const state = ref.current;
    clearTimeout(state.timer);
    if (document.visibilityState === "hidden") return;
    const at = state.clock.at(steadyNow());
    const { run, show: section, wakeAt } = nextStep(state.run, at);
    state.run = run;
    const i = run.song ? findSong(songs, { ...run.song, index: songs.length }) : -1;
    setRunning(i >= 0);
    if (section && i >= 0) show(i, section);
    if (wakeAt !== null) state.timer = setTimeout(() => proceedRef.current(), Math.max(0, Math.ceil(wakeAt - at)));
  }

  /** `sentAt`: when the server sent the cue, on its `clock`. */
  function follow(cue: StreamedCue, sentAt: number, clock: ServerClock) {
    const state = ref.current;
    const now = steadyNow();
    const run = takeCue(state.run, cue, sentAt, clock.at(now), state.clock.at(now));
    if (!run) return;
    // the end of another run leaves the plan, and its times, as they are
    if (run.play === cue.play) state.clock = clock;
    // the server repeats the start for a device that connects again: only one that missed it opens the song
    const newRun = run.song !== null && run.play !== state.run.play;
    state.run = run;
    const i = findSong(songs, { ...cue, index: songs.length });
    if (cue.start && newRun && i >= 0) open(i, cue, run);
    proceed();
  }

  const dismissMismatch = useCallback(() => setMismatch(null), []);
  return { follow, clockChanged: proceed, interrupt, running, mismatch, dismissMismatch };
}
