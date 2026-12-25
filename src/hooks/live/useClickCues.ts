"use client";

// Page cues from ClickTrack, the click-track app: which section the band plays now and which one starts in how many
// milliseconds (src/app/api/live/cue/[id]/route.ts). The section about to start is scrolled onto the screen in time,
// by the shortest way. Every device does that for itself; the others in the group are not told to follow.
//
// Each section moves the sheet once at most: whoever scrolls away afterwards is left alone until the next one.

import { useCallback, useEffect, useRef, useState } from "react";
import { matchSection, missingSections } from "@/lib/chordpro/sectionNames";
import { animateScroll, extentsOf, shortestScroll } from "@/lib/client/cueScroll";
import { findSong } from "@/lib/client/liveSync/positions";
import type { CueSection, LiveCue, LiveSong } from "@/lib/liveTypes";
import type { SongSheet } from "./useSongKeys";
import type { SongStrip } from "./useSongStrip";

/** The scrolling is over a second before the first click of the section; the rest is for the cue's way to here. */
const READY_BEFORE_MS = 1000 + 100;
const SCROLL_MS = 600;
/** Runs of the click that are over; what still arrives from them is dropped. */
const REMEMBERED_RUNS = 20;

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
  const run = useRef({
    /** The run of the click that leads, and its latest cue. */
    play: "",
    seq: 0,
    over: [] as string[],
    /** Section that sounds, by its place in the track. */
    now: -1,
    /** Upcoming section that has moved the sheet already (or did not need to). */
    shown: -1,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    stopScroll: null as (() => void) | null,
  });

  /** This person moves the sheet: a scroll that is running stops where it is. True if there was one. */
  const interrupt = useCallback((): boolean => {
    const { stopScroll } = run.current;
    run.current.stopScroll = null;
    stopScroll?.();
    return stopScroll !== null;
  }, []);

  useEffect(() => {
    const state = run.current;
    if (!on) return;
    return () => { clearTimeout(state.timer); interrupt(); };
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
    run.current.stopScroll = animateScroll(slot, top, SCROLL_MS, () => { run.current.stopScroll = null; });
  }

  /** False for a cue that came late: a newer one was there already, or its run is over. */
  function isNews({ play, seq }: LiveCue): boolean {
    const state = run.current;
    if (play === state.play) {
      if (seq <= state.seq) return false;
    } else {
      if (state.over.includes(play)) return false;
      state.over = [...state.over, state.play].slice(-REMEMBERED_RUNS);
      state.play = play;
      state.now = state.shown = -1;
    }
    state.seq = seq;
    return true;
  }

  /** A song starts: it comes onto the screen, at the section it starts with. */
  function open(i: number, { play, sections = [], now, next }: LiveCue) {
    const missing = missingSections(sections, partsOf(i));
    setMismatch(missing.length ? { play, missing } : null);
    if (i === songIndexRef.current) return;
    interrupt();
    const first = now ?? next;
    onScrollTo(i, (first && wayTo(i, first, 0)) ?? 0);
  }

  function follow(cue: LiveCue) {
    const state = run.current;
    // the server repeats the start for a device that connects again: only one that missed it opens the song
    const newRun = cue.play !== state.play;
    if (!isNews(cue)) return;
    const { now, next } = cue;
    clearTimeout(state.timer);
    if (cue.stop) return;
    const i = findSong(songs, { ...cue, index: songs.length });
    if (i < 0) return;
    if (cue.start && newRun) open(i, cue);
    // this person looks at another song
    else if (i !== songIndexRef.current) return;

    const wait = next ? next.inMs - READY_BEFORE_MS - SCROLL_MS : Infinity;
    if (now && now.index !== state.now) {
      // it was scrolled to before it started, unless that cue did not get here; too late when the next one is due
      if (state.shown !== now.index && wait > 0) show(i, now);
      state.now = now.index;
      state.shown = -1;
    }
    if (!next) state.shown = -1;
    if (!next || state.shown === next.index) return;
    state.shown = -1;
    state.timer = setTimeout(() => {
      state.shown = next.index;
      show(i, next);
    }, Math.max(0, wait));
  }

  return { follow, interrupt, mismatch, dismissMismatch: useCallback(() => setMismatch(null), []) };
}
