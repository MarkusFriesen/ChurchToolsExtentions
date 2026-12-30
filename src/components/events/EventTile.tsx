"use client";

import type { MouseEvent, ReactNode } from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { format } from "date-fns";
import type { ListedEvent } from "@/hooks/useEventList";
import { colors } from "@/theme";
import { useI18n } from "@/i18n/client";

interface EventTileProps extends ListedEvent {
  /** The tile is a link, … */
  href?: string;
  /** … it opens and closes something right below it, the element with the id `controls`, or it only shows the event. */
  open?: boolean;
  controls?: string;
  onClick?: (e: MouseEvent<HTMLElement>) => void;
  /** At the right end. */
  children?: ReactNode;
}

const TILE_SX = {
  width: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-start",
  textAlign: "left",
  gap: 2,
  p: 2,
  borderRadius: "12px",
  bgcolor: colors.surfaceContainer,
} as const;

/** One event in a list of events: date, name, time and number of songs. */
export default function EventTile({ event, songs, href, open = false, controls, onClick, children }: EventTileProps) {
  const { t: { events: t }, dateLocale } = useI18n();
  const start = new Date(event.startDate);
  const content = (
    <>
      <Box sx={{ minWidth: 56, textAlign: "center", flexShrink: 0 }}>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: "block", textTransform: "uppercase", fontWeight: 600 }}
        >
          {format(start, "EEE", { locale: dateLocale })}
        </Typography>
        <Typography sx={{ fontSize: "1.9rem", fontWeight: 700, lineHeight: 1.1, color: colors.accent }}>
          {format(start, "d")}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1 }}>
          {format(start, "MMM", { locale: dateLocale })}
        </Typography>
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography sx={{ fontWeight: 700 }}>{event.name || t.unnamed}</Typography>
        <Typography variant="body2" color="text.secondary">
          {format(start, t.dateFormat, { locale: dateLocale })}
          {` · ${t.songCount(songs)}`}
        </Typography>
      </Box>
      {children}
    </>
  );
  if (!href && !onClick) return <Box sx={TILE_SX}>{content}</Box>;
  const action = href
    ? { component: Link, href }
    : { onClick, "aria-expanded": open, "aria-controls": open ? controls : undefined };
  return (
    <ButtonBase
      {...action}
      sx={{
        ...TILE_SX,
        ...(open && { borderRadius: "11px 11px 0 0", bgcolor: colors.accentLow }),
        transition: "background-color 120ms",
        "&:hover": { bgcolor: open ? colors.accentLow : colors.surfaceHigh },
      }}
    >
      {content}
    </ButtonBase>
  );
}
