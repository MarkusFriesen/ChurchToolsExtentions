"use client";

import { useRef } from "react";
import Box from "@mui/material/Box";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import EventSongs from "@/components/EventSongs";
import EventTile from "@/components/events/EventTile";
import type { ListedEvent } from "@/hooks/useEventList";
import { colors } from "@/theme";

/** If the opened service starts below this share of the viewport height, it scrolls to the top. */
const MAX_TOP_RATIO = 0.5;

interface EventDownloadProps {
  item: ListedEvent;
  open: boolean;
  onToggle: (eventId: number, tile: HTMLElement) => void;
}

/** A service of the download page; open, its songs are below it. */
export default function EventDownload({ item, open, onToggle }: EventDownloadProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { id } = item.event;
  const songsId = `event-songs-${id}`;

  function reveal() {
    const el = ref.current;
    if (!el || el.getBoundingClientRect().top <= window.innerHeight * MAX_TOP_RATIO) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }

  return (
    <Box
      ref={ref}
      sx={{
        // clear of the sticky app header (64px)
        scrollMarginTop: "76px",
        borderRadius: "12px",
        bgcolor: open ? "background.paper" : "transparent",
        border: "1px solid",
        borderColor: open ? colors.outlineVariant : "transparent",
      }}
    >
      <Box component="h3" sx={{ m: 0, font: "inherit" }}>
        <EventTile {...item} open={open} controls={songsId} onClick={(e) => onToggle(id, e.currentTarget)}>
          <ExpandMoreIcon
            sx={{
              flexShrink: 0,
              color: colors.onSurfaceVariant,
              transform: open ? "rotate(180deg)" : "none",
              transition: "transform 200ms",
              "@media (prefers-reduced-motion: reduce)": { transition: "none" },
            }}
          />
        </EventTile>
      </Box>
      {open && (
        <Box id={songsId}>
          <EventSongs eventId={id} onOpened={reveal} />
        </Box>
      )}
    </Box>
  );
}
