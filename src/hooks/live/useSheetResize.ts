"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";
import type { LiveSong } from "@/lib/liveTypes";

/** The sheet has its new size when nothing changed for this long. */
const RESIZE_SETTLE_MS = 150;

interface Options {
  slotRefs: RefObject<(HTMLDivElement | null)[]>;
  songIndex: number;
  songs: LiveSong[];
  live: boolean;
  /** Counts the connections (LiveSyncState). */
  connection: number;
  onResize: () => void;
}

/**
 * Watches the size of the song on screen and of its sheet: rotation, text size, key, full screen. Also calls once for
 * every song that comes onto the screen, and for every new connection.
 */
export function useSheetResize({ slotRefs, songIndex, songs, live, connection, onResize }: Options) {
  const resized = useEffectEvent(onResize);
  useEffect(() => {
    const slot = slotRefs.current[songIndex];
    if (!live || !slot) return;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(() => {
      clearTimeout(settle);
      settle = setTimeout(() => resized(), RESIZE_SETTLE_MS);
    });
    observer.observe(slot);
    if (slot.firstElementChild) observer.observe(slot.firstElementChild);
    return () => { observer.disconnect(); clearTimeout(settle); };
  }, [live, connection, songIndex, songs, slotRefs]);
}
