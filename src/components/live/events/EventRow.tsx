"use client";

import Link from "next/link";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import CloudDoneOutlinedIcon from "@mui/icons-material/CloudDoneOutlined";
import { format } from "date-fns";
import type { ListedEvent } from "@/hooks/live/useLiveEvents";
import { colors } from "@/theme";
import { useI18n } from "@/i18n/client";

/** An event of the Live list; `saved`: it opens without a connection too. */
export default function EventRow({ event, songs, saved }: ListedEvent & { saved: boolean }) {
  const { t: { live: t }, dateLocale } = useI18n();
  const start = new Date(event.startDate);
  return (
    <ButtonBase
      component={Link}
      href={`/live?event=${event.id}`}
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-start",
        textAlign: "left",
        gap: 2,
        p: 2,
        borderRadius: "12px",
        bgcolor: colors.surfaceContainer,
        transition: "background-color 120ms",
        "&:hover": { bgcolor: colors.surfaceHigh },
      }}
    >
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
        <Typography sx={{ fontWeight: 700 }}>{event.name || t.events.unnamed}</Typography>
        <Typography variant="body2" color="text.secondary">
          {format(start, t.dateFormats.eventRow, { locale: dateLocale })}
          {` · ${t.events.songCount(songs)}`}
        </Typography>
      </Box>
      {saved && (
        <Box
          component="span"
          title={t.events.savedTitle}
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 0.5,
            color: colors.onSurfaceVariant,
            fontSize: "0.8rem",
            flexShrink: 0,
          }}
        >
          <CloudDoneOutlinedIcon fontSize="small" />
          <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>{t.events.saved}</Box>
        </Box>
      )}
    </ButtonBase>
  );
}
