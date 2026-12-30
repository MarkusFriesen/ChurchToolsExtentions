"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { ByHandNotices } from "@/lib/client/byHandNotices";
import type { NowPlaying } from "@/lib/liveTypes";

/** The song that plays now, for the hub page; `onByHand` once when one starts that has to be turned by hand. */
export function useNowPlaying(onByHand: (song: NowPlaying) => void): NowPlaying | null {
  const [song, setSong] = useState<NowPlaying | null>(null);
  const started = useEffectEvent(onByHand);
  useEffect(() => {
    const notices = new ByHandNotices();
    const source = new EventSource("/api/hub/now-playing"); // connects again by itself
    source.onmessage = ({ data }: MessageEvent<string>) => {
      const next = JSON.parse(data) as NowPlaying | null;
      setSong(next);
      if (notices.isNew(next) && next) started(next);
    };
    // without the hub nobody knows whether it still plays
    source.onerror = () => setSong(null);
    return () => source.close();
  }, []);
  return song;
}
