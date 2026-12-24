"use client";

import { useRef, type TouchEvent, type UIEvent } from "react";
import type { GroupSync } from "./useGroupSync";
import type { SongStrip } from "./useSongStrip";

/** A finger that moved this far sideways swiped (only where the browser does not handle swipes itself, see `held`). */
const SWIPE_MIN_PX = 50;

/** The finger is on something that scrolls sideways itself (a wide tab). */
function inWideTab(target: EventTarget): boolean {
  const tab = (target as HTMLElement).closest("[data-scroll-x]");
  return !!tab && tab.scrollWidth > tab.clientWidth;
}

/**
 * Scrolling and swiping between the songs: the handlers of the strip. `step`: one page turn, as the footswitch does.
 */
export function useStripGestures(strip: SongStrip, group: GroupSync, hasSongs: boolean, step: (dir: 1 | -1) => void) {
  const { swiperRef, touchRef, slidingRef, songIndex, songAt, changeSong, scrollToSong, setSliding } = strip;
  /** Start of a swipe that this app handles itself, since the browser's is blocked. */
  const swipeRef = useRef<{ x: number; y: number } | null>(null);

  const onScroll = () => {
    const el = swiperRef.current;
    if (!el || !el.clientWidth || !hasSongs) return;
    const i = songAt(el);
    setSliding(true);
    group.scheduleSync();
    if (i === songIndex) return;
    if (!touchRef.current) group.leadSwipe(i);
    changeSong(i);
  };

  const onTouchStart = (e: TouchEvent<HTMLElement>) => {
    const { clientX: x, clientY: y } = e.touches[0];
    if (!touchRef.current || touchRef.current.panning) touchRef.current = { song: songAt(e.currentTarget), x };
    const own = group.held && !slidingRef.current && e.touches.length === 1 && !inWideTab(e.target);
    swipeRef.current = own ? { x, y } : null;
  };

  /** The finger is off the sheet. */
  const onLetGo = (el: HTMLElement) => {
    const from = touchRef.current;
    touchRef.current = null;
    if (!from) return;
    if (songAt(el) !== from.song) group.leadSwipe(songAt(el));
    if (slidingRef.current) group.scheduleSync();
  };

  const onTouchEnd = (e: TouchEvent<HTMLElement>) => {
    const start = swipeRef.current;
    const touch = touchRef.current;
    swipeRef.current = null;
    if (e.touches.length) return;
    const { clientX: x, clientY: y } = e.changedTouches[0];
    // this person swiped while the strip was on its way to a place of the group: the swipe decides
    if (touch && slidingRef.current && Math.abs(x - touch.x) >= SWIPE_MIN_PX) group.dropTarget();
    onLetGo(e.currentTarget);
    if (!start) return;
    const dx = x - start.x;
    const dy = y - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < 2 * Math.abs(dy)) return;
    if (dx < 0) step(1);
    else if (songIndex > 0) scrollToSong(songIndex - 1, true); // the others follow as with any other swipe
  };

  /** The browser scrolls with the finger from here on. */
  const onTouchCancel = () => {
    swipeRef.current = null;
    if (touchRef.current) touchRef.current.panning = true;
    group.dropTarget();
  };

  const onScrollEnd = (e: UIEvent<HTMLElement>) => {
    if (touchRef.current?.panning) onLetGo(swiperRef.current ?? e.currentTarget);
  };

  return { onScroll, onTouchStart, onTouchEnd, onTouchCancel, onScrollEnd };
}
