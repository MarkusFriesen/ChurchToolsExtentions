"use client";

// Lets the click track scroll this device in between what the person and the group do (useGroupSync). A scroll of the
// click track is nobody's page turn: the others are not told to follow, they only hear what this device sees then.

import { useCallback, useRef, type RefObject } from "react";
import { SCROLL_MS } from "@/lib/client/cueFollower";
import { animateScroll } from "@/lib/client/cueScroll";
import { screenAt, type RestingScreen } from "@/lib/client/liveSync/pages";
import type { SongStrip } from "./useSongStrip";

/** How long after a tap, swipe or key a settled scroll still counts as this person's own page turn. */
export const OWN_MOVE_WINDOW_MS = 2500;

/** Where the scrolling of this device stands. */
export interface ScrollState {
  /** Time of this person's last touch, scroll or key; 0: what scrolls since is not theirs. */
  ownMoveAt: number;
  /** Runs while something scrolls, and until it has settled. */
  timer: ReturnType<typeof setTimeout> | null;
  /** Where a scroll that is still running will end; `byClick`: the click track scrolls there. */
  target: { song: number; top: number; byClick?: boolean } | null;
  /** The screen after the last scroll: a place is new only if the line at the top changed, not the size. */
  rest: RestingScreen | null;
}

/** What the group sync lends to the click track. */
export interface GroupScroll {
  stateRef: RefObject<ScrollState>;
  /** Brings a song onto the screen, scrolled down to `top`; nothing if it is there already. */
  openSong: (i: number, top: number) => void;
  scheduleSync: () => void;
}

export function useCueScroll(
  { slotRefs, songIndexRef, touchRef }: SongStrip,
  { stateRef, openSong, scheduleSync }: GroupScroll,
) {
  const stopRef = useRef<(() => void) | null>(null);

  /** Stops a scroll of the click track where it is. True if there was one. */
  const stop = useCallback((): boolean => {
    const running = stopRef.current;
    stopRef.current = null;
    running?.();
    return running !== null;
  }, []);

  /** Scrolls this device to `top` of song i, which is opened if another one is on the screen. */
  function scrollTo(i: number, top: number) {
    const slot = slotRefs.current[i];
    if (!slot) return;
    stop();
    const state = stateRef.current;
    state.ownMoveAt = 0;
    state.target = { song: i, top, byClick: true };
    if (i !== songIndexRef.current) openSong(i, top);
    else stopRef.current = animateScroll(slot, top, SCROLL_MS, () => { stopRef.current = null; });
    scheduleSync();
  }

  /**
   * This person moves the sheet now: a scroll of the click track stops, and how far it had come is not their page turn,
   * only what they scroll from here.
   */
  function handOver() {
    const state = stateRef.current;
    if (!state.target?.byClick) return;
    const { song, top } = state.target;
    state.target = stop() ? null : { song, top };
    const i = songIndexRef.current;
    const slot = slotRefs.current[i];
    if (slot) state.rest = screenAt(i, slot);
  }

  /** A finger is on the sheet, or it still runs on from this person's flick. */
  function inHand(): boolean {
    // once the browser pans the sheet with the finger, nobody says when it is off again: then only the scrolling counts
    if (touchRef.current && !touchRef.current.panning) return true;
    const { ownMoveAt, timer } = stateRef.current;
    return ownMoveAt > 0 && timer !== null;
  }

  /** The same, and for a while after: what this person has just turned to is not taken away. */
  const justMoved = () => inHand() || Date.now() - stateRef.current.ownMoveAt < OWN_MOVE_WINDOW_MS;

  return { scrollTo, stop, handOver, inHand, justMoved };
}
