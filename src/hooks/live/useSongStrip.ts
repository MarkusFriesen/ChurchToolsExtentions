"use client";

// The songs of the song view sit side by side in a horizontal strip, one screen wide each; a song that is longer than
// the screen scrolls down in its slot. This hook knows the strip's elements, its size and the song on screen.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { scrollBehavior } from "@/lib/client/scrollStep";

/** A finger on the sheet: the song it started on, and where. */
export interface SheetTouch {
  song: number;
  x: number;
  /** The browser scrolls with the finger. Chrome then reports no more touches, only the end of the scrolling. */
  panning?: boolean;
}

/** A new height alone is taken over once it has settled for this long. */
const HEIGHT_SETTLE_MS = 150;
const posKey = (eventId: number) => `live-pos:${eventId}`;

export type SongStrip = ReturnType<typeof useSongStrip>;

/** `ready`: changes when the setlist is loaded, i.e. when the songs can be laid out. */
export function useSongStrip(eventId: number, songCount: number, ready: string) {
  /** Song on screen. */
  const [songIndex, setSongIndex] = useState(0);
  const songIndexRef = useRef(songIndex);
  useEffect(() => { songIndexRef.current = songIndex; }, [songIndex]);

  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const swiperRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const restoredRef = useRef(false);
  const touchRef = useRef<SheetTouch | null>(null);
  /** The strip is on its way to a song. */
  const slidingRef = useRef(false);
  /** Others have not seen the end of the song yet, so a swipe must not go to the next one (useGroupSync). */
  const holdRef = useRef(false);

  /**
   * Blocks sideways swipes while the song is held. Never while the strip is sliding: Safari stops a scroll where it is
   * when the overflow changes, which left the screen stuck between two songs.
   */
  const applyHold = useCallback(() => {
    if (!swiperRef.current) return;
    swiperRef.current.style.overflowX = holdRef.current && !slidingRef.current ? "hidden" : "auto";
  }, []);
  const setHold = useCallback((held: boolean) => { holdRef.current = held; applyHold(); }, [applyHold]);
  const setSliding = useCallback((sliding: boolean) => { slidingRef.current = sliding; }, []);

  /** Goes to a song; `at`: where it is scrolled to there (a number: that far down). */
  const scrollToSong = useCallback((i: number, smooth: boolean, at: "top" | "bottom" | "keep" | number = "keep") => {
    const el = swiperRef.current;
    if (!el || !el.clientWidth) return;
    if (Math.abs(el.scrollLeft - i * el.clientWidth) > 1) {
      slidingRef.current = true;
      applyHold();
    }
    const slot = slotRefs.current[i];
    if (slot && at === "top") slot.scrollTop = 0;
    if (slot && at === "bottom") slot.scrollTop = slot.scrollHeight;
    if (slot && typeof at === "number") slot.scrollTop = at;
    el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? scrollBehavior() : "auto" });
  }, [applyHold]);

  // the screen size (and whether the songs can be laid out at all). A new width (rotation, window) applies at once.
  // A new height alone waits until it has settled: the bars change it on every frame while they slide in and out of
  // full screen, and laying out every song again on each of those frames made the animation stutter.
  useLayoutEffect(() => {
    const el = swiperRef.current;
    if (!el) return;
    let settle: ReturnType<typeof setTimeout> | undefined;
    let width = 0;
    const apply = () => {
      width = el.clientWidth;
      setViewport({ w: width, h: el.clientHeight });
    };
    const observer = new ResizeObserver(() => {
      clearTimeout(settle);
      if (width > 0 && el.clientWidth === width) settle = setTimeout(apply, HEIGHT_SETTLE_MS);
      else apply();
    });
    observer.observe(el);
    return () => { observer.disconnect(); clearTimeout(settle); };
  }, [ready]);

  // keep the song on screen when the size changes; on first opening, the song that was open last time
  useLayoutEffect(() => {
    if (!viewport.w || !songCount) return;
    if (!restoredRef.current) {
      restoredRef.current = true;
      const saved = Number(sessionStorage.getItem(posKey(eventId)) ?? 0);
      const song = Math.max(0, Math.min(songCount - 1, Number.isFinite(saved) ? saved : 0));
      setSongIndex(song);
      songIndexRef.current = song;
    }
    scrollToSong(songIndexRef.current, false);
  }, [songCount, eventId, scrollToSong, viewport.w]);

  /** The song the strip shows (most of). */
  const songAt = (el: HTMLElement) =>
    Math.max(0, Math.min(songCount - 1, Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));

  /** Another song has scrolled onto the screen; it is opened again when the page reloads. */
  const changeSong = (i: number) => {
    setSongIndex(i);
    try { sessionStorage.setItem(posKey(eventId), String(i)); } catch { /* private mode */ }
  };

  return {
    swiperRef, slotRefs, touchRef, slidingRef, songIndexRef,
    songIndex, setSongIndex, changeSong, songAt, scrollToSong, viewport, applyHold, setHold, setSliding,
  };
}
