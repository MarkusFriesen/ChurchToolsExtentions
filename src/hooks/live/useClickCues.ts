"use client";

// Page cues from ClickTrack, the click-track app: which section the band plays now and which one starts in how many
// milliseconds (src/app/api/live/cue/[id]/route.ts). The section about to start is scrolled onto the screen in time,
// by the shortest way. Every device does that for itself; the others in the group are not told to follow.
//
// What is due when is decided in cueFollower.ts, how the sheet scrolls in useCueScroll.ts. Whoever has a hand on the
// sheet goes first: each section moves it once at most, and not while they scroll.

import { useCallback, useEffect, useRef, useState } from "react";
import { matchSection, missingSections } from "@/lib/chordpro/sectionNames";
import { CueFollower } from "@/lib/client/cueFollower";
import { extentsOf, shortestScroll } from "@/lib/client/cueScroll";
import { findSong } from "@/lib/client/liveSync/positions";
import type { LiveSong } from "@/lib/liveTypes";
import type { CueSection, LiveCue } from "@/lib/pageCue";
import { useCueScroll, type GroupScroll } from "./useCueScroll";
import type { SongSheet } from "./useSongKeys";
import type { SongStrip } from "./useSongStrip";

/** So often it is looked whether this person's hand is off the sheet. */
const RETRY_MS = 200;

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
  const [follower] = useState(() => new CueFollower());
  const scroll = useCueScroll(strip, group);
  const { stop } = scroll;
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The song that was on the screen when a start had to wait for this person's hand. */
  const waitingRef = useRef<{ play: string; song: number } | null>(null);

  useEffect(() => {
    if (!on) return;
    return () => { clearTimeout(timerRef.current); stop(); };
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
   * A song starts: it comes onto the screen, at the section it starts with. False: not yet, this person has a hand on
   * the sheet. If they go to another song in the meantime, that is where they want to be.
   */
  function open(i: number, sections: CueSection[], { play, now, next }: LiveCue, at: number): boolean {
    const waiting = waitingRef.current?.play === play ? waitingRef.current : { play, song: songIndexRef.current };
    const elsewhere = i !== songIndexRef.current;
    if (elsewhere && waiting.song === songIndexRef.current && scroll.justMoved()) {
      waitingRef.current = waiting;
      return false;
    }
    waitingRef.current = null;
    follower.opened(at);
    if (elsewhere && waiting.song !== songIndexRef.current) return true;
    const missing = missingSections(sections, partsOf(i));
    setMismatch(missing.length ? { play, missing } : null);
    const first = now ?? next;
    if (elsewhere) scroll.scrollTo(i, (first && wayTo(i, first, 0)) ?? 0);
    return true;
  }

  /** Does what is due now, and comes back when there is more to do. */
  function advance() {
    clearTimeout(timerRef.current);
    const later = (ms: number) => { timerRef.current = setTimeout(() => advanceRef.current(), ms); };
    const { cue } = follower;
    const i = cue ? findSong(songs, cue) : -1;
    if (!cue || i < 0) return;
    const at = performance.now();
    const sections = follower.toOpen(at);
    if (sections && !open(i, sections, cue, at)) return later(RETRY_MS);
    if (i !== songIndexRef.current) return; // this person looks at another song

    const { show: due } = follower.step(at);
    if (due) {
      const busy = scroll.inHand();
      if (busy && due.startsIn > 0) return later(RETRY_MS);
      follower.done(due.section);
      if (!busy) show(i, due.section);
    }
    const { wait } = follower.step(at);
    if (wait !== undefined) later(wait);
  }
  // a timer that is set now has to know the songs and sheets of then
  const advanceRef = useRef(advance);
  useEffect(() => { advanceRef.current = advance; });

  /** A cue has arrived. */
  function follow(cue: LiveCue) {
    if (follower.take(cue, performance.now())) advance();
  }

  return {
    follow, stop, handOver: scroll.handOver, mismatch, dismissMismatch: useCallback(() => setMismatch(null), []),
  };
}
