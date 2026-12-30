"use client";

import { useLayoutEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import EventDownload from "@/components/EventDownload";
import EventList from "@/components/events/EventList";
import Tour from "@/components/tour/Tour";
import { useEventList } from "@/hooks/useEventList";
import { useT } from "@/i18n/client";

/** The upcoming services; the songs of one open right below it, one service at a time (`?event=` in the address). */
export default function SongDownloader() {
  const t = useT();
  const state = useEventList({ offline: false, fromChurchTools: true });
  const openId = Number(useSearchParams().get("event")) || null;

  // Closing a service above moves the one just tapped up, maybe off the screen: the page scrolls along with it.
  const tapped = useRef<{ tile: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!tapped.current) return;
    const { tile, top } = tapped.current;
    tapped.current = null;
    window.scrollBy({ top: tile.getBoundingClientRect().top - top, behavior: "instant" });
  }, [openId]);

  function toggle(eventId: number, tile: HTMLElement) {
    tapped.current = { tile, top: tile.getBoundingClientRect().top };
    window.history.replaceState(null, "", eventId === openId ? "/" : `/?event=${eventId}`);
  }

  return (
    <>
      <Tour name="download" />
      <Tour name="songs" />
      <EventList title={t.header.sections.download} state={state} component="section">
        {(item) => (
          <EventDownload key={item.event.id} item={item} open={item.event.id === openId} onToggle={toggle} />
        )}
      </EventList>
    </>
  );
}
