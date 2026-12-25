"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";
import type { LiveSong } from "@/lib/liveTypes";

const LAYOUT_SETTLE_MS = 150;

interface Options {
  slotRefs: RefObject<(HTMLDivElement | null)[]>;
  songIndex: number;
  songs: LiveSong[];
  live: boolean;
  /** Counts the connections (LiveSyncState). */
  connection: number;
  /** A song, or a connection, is new: whatever was reported before no longer counts. */
  onNew: () => void;
  onLayout: () => void;
}

/**
 * What a device sees also changes without scrolling: rotation, text size, key, full screen, another song. A new
 * connection tells the others in any case.
 */
export function useSheetLayout({ slotRefs, songIndex, songs, live, connection, onNew, onLayout }: Options) {
  const isNew = useEffectEvent(onNew);
  const changed = useEffectEvent(onLayout);
  useEffect(() => {
    const slot = slotRefs.current[songIndex];
    if (!live || !slot) return;
    isNew();
    let settle: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(() => {
      clearTimeout(settle);
      settle = setTimeout(() => changed(), LAYOUT_SETTLE_MS);
    });
    observer.observe(slot);
    if (slot.firstElementChild) observer.observe(slot.firstElementChild);
    return () => { observer.disconnect(); clearTimeout(settle); };
  }, [live, connection, songIndex, songs, slotRefs]);
}
