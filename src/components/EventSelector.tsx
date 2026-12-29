"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { format } from "date-fns";
import { eventStart } from "@/lib/client/dates";
import { tourMark } from "@/lib/client/tourSteps";
import { colors } from "@/theme";
import type { CtEvent } from "@/lib/types";
import { useI18n } from "@/i18n/client";

interface EventSelectorProps {
  day: Date;
  events: CtEvent[];
  loading: boolean;
  error: string | null;
  selectedEventId: number | null;
  onSelect: (eventId: number) => void;
  /** On a day without events: the next day that has some, if one is known. */
  nextDay: Date | null;
  onSelectDay: (day: Date) => void;
}

export default function EventSelector({
  day,
  events,
  loading,
  error,
  selectedEventId,
  onSelect,
  nextDay,
  onSelectDay,
}: EventSelectorProps) {
  const { t, dateLocale } = useI18n();
  const heading = t.download.events.heading(format(day, t.download.events.dayFormat, { locale: dateLocale }));

  return (
    <Box {...(loading ? undefined : tourMark("day"))}>
      <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
        {heading}
      </Typography>
      {loading && <LinearProgress sx={{ mb: 1 }} />}
      {error && (
        <Alert severity="error" sx={{ mb: 1 }}>
          {error}
        </Alert>
      )}
      {!loading && !error && events.length === 0 && (
        <>
          <Typography color="text.secondary">{t.download.events.none}</Typography>
          {nextDay && (
            <Button variant="outlined" onClick={() => onSelectDay(nextDay)} sx={{ mt: 1.5 }}>
              {t.download.events.next(format(nextDay, t.download.events.nextFormat, { locale: dateLocale }))}
            </Button>
          )}
        </>
      )}
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
        {events.map((event) => {
          const start = eventStart(event);
          const selected = selectedEventId === event.id;
          return (
            <ButtonBase
              key={event.id}
              onClick={() => onSelect(event.id)}
              aria-pressed={selected}
              sx={{
                display: "flex",
                alignItems: "stretch",
                justifyContent: "flex-start",
                textAlign: "left",
                gap: 2,
                p: 2,
                borderRadius: "12px",
                bgcolor: selected ? colors.accentLow : colors.surfaceContainer,
                border: "2px solid",
                borderColor: selected ? colors.accent : "transparent",
                transition: "background-color 120ms, border-color 120ms",
                "&:hover": { bgcolor: selected ? colors.accentLow : colors.surfaceHigh },
              }}
            >
              <Box sx={{ minWidth: 56, textAlign: "center", flexShrink: 0 }}>
                <Typography
                  variant="caption"
                  sx={{ display: "block", textTransform: "uppercase", fontWeight: 600 }}
                  color="text.secondary"
                >
                  {format(start, "EEE", { locale: dateLocale })}
                </Typography>
                <Typography
                  sx={{ fontSize: "1.9rem", fontWeight: 700, lineHeight: 1.1, color: colors.accent }}
                >
                  {format(start, "d")}
                </Typography>
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700 }}>{event.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {t.download.events.time(format(start, "HH:mm"))}
                </Typography>
                {event.description && (
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ whiteSpace: "pre-line" }}
                  >
                    {event.description}
                  </Typography>
                )}
              </Box>
            </ButtonBase>
          );
        })}
      </Box>
    </Box>
  );
}
