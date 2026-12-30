"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { ByHandNotices } from "@/lib/client/byHandNotices";
import type { ByHandSong } from "@/lib/liveTypes";

/** The song that plays now and has to be turned by hand, on the hub page; `onStart` once when one starts. */
export function useByHandSong(onStart: (song: ByHandSong) => void): ByHandSong | null {
  const [song, setSong] = useState<ByHandSong | null>(null);
  const started = useEffectEvent(onStart);
  useEffect(() => {
    const notices = new ByHandNotices();
    const source = new EventSource("/api/hub/by-hand"); // connects again by itself
    source.onmessage = ({ data }: MessageEvent<string>) => {
      const next = JSON.parse(data) as ByHandSong | null;
      setSong(next);
      if (notices.isNew(next) && next) started(next);
    };
    return () => source.close();
  }, []);
  return song;
}
