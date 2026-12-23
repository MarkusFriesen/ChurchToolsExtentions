"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import LinearProgress from "@mui/material/LinearProgress";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import CloudDoneOutlinedIcon from "@mui/icons-material/CloudDoneOutlined";
import CloudOffOutlinedIcon from "@mui/icons-material/CloudOffOutlined";
import FilterListIcon from "@mui/icons-material/FilterList";
import { addDays, format, type Locale as DateFnsLocale } from "date-fns";
import { fetchLiveEvents, NetworkError } from "@/lib/client/api";
import { getPref, listSavedSetlists, setPref } from "@/lib/client/liveStore";
import type { LiveEvent } from "@/lib/liveTypes";
import { colors } from "@/theme";
import { useI18n } from "@/i18n/client";
import type { Messages } from "@/i18n/messages";
import { InstallHint, UpdateReady } from "./PwaNotices";

/** Which events the list shows: weekdays (0 = Sunday, as Date.getDay) and how many weeks ahead. Saved per device. */
interface EventFilter { days: number[]; weeks: number }
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const DEFAULT_FILTER: EventFilter = { days: ALL_DAYS, weeks: 4 };
const WEEK_CHOICES = [1, 2, 3, 4, 6, 8];
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
/** The list starts this many days before today (an evening service is still there the next morning). */
const DAYS_BACK = 1;
/** An event leaves the list this long after it ended. */
const HIDE_AFTER_END_HOURS = 6;
const FILTER_PREF = "eventsFilter";

const ymd = (d: Date) => format(d, "yyyy-MM-dd");
const dayName = (day: number, form: "EEEEEE" | "EEEE", locale: DateFnsLocale) =>
  format(new Date(2024, 0, 7 + day), form, { locale }); // 7 Jan 2024 is a Sunday

function filterSummary(f: EventFilter, t: Messages["live"]["events"], locale: DateFnsLocale): string {
  const days = f.days.length === 7 ? t.allDays : WEEKDAY_ORDER.filter((d) => f.days.includes(d)).map((d) => dayName(d, "EEEEEE", locale)).join(", ");
  return `${days} · ${t.weeks(f.weeks)}`;
}

const notOver = (e: { startDate: string; endDate: string }) =>
  Date.parse(e.endDate || e.startDate) > Date.now() - HIDE_AFTER_END_HOURS * 3600_000;

function inFilter(e: { startDate: string }, f: EventFilter): boolean {
  const start = new Date(e.startDate);
  return f.days.includes(start.getDay()) && ymd(start) <= ymd(addDays(new Date(), f.weeks * 7));
}

function EventRow({ event, songs, saved }: { event: Omit<LiveEvent, "songs">; songs?: number; saved: boolean }) {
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
        <Typography variant="caption" sx={{ display: "block", textTransform: "uppercase", fontWeight: 600 }} color="text.secondary">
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
          {songs !== undefined && ` · ${t.events.songCount(songs)}`}
        </Typography>
      </Box>
      {saved && (
        <Box
          component="span"
          title={t.events.savedTitle}
          sx={{ display: "flex", alignItems: "center", gap: 0.5, color: colors.onSurfaceVariant, fontSize: "0.8rem", flexShrink: 0 }}
        >
          <CloudDoneOutlinedIcon fontSize="small" />
          <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>{t.events.saved}</Box>
        </Box>
      )}
    </ButtonBase>
  );
}

export default function LiveEvents() {
  const { t: { live: { events: t } }, dateLocale } = useI18n();
  const [filter, setFilterState] = useState<EventFilter | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [events, setEvents] = useState<LiveEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [saved, setSaved] = useState<{ event: Omit<LiveEvent, "songs">; songs: number }[]>([]);

  useEffect(() => {
    void getPref<EventFilter>(FILTER_PREF, DEFAULT_FILTER).then((f) => setFilterState({ ...DEFAULT_FILTER, ...f }));
    void listSavedSetlists().then((list) => setSaved(list.map((s) => ({ event: s.event, songs: s.songs.length }))));
  }, []);

  const weeks = filter?.weeks;
  const daysKey = filter ? [...filter.days].sort().join(",") : undefined;
  useEffect(() => {
    if (!weeks || !daysKey) return;
    const controller = new AbortController();
    const from = addDays(new Date(), -DAYS_BACK);
    const to = addDays(new Date(), weeks * 7);
    fetchLiveEvents(ymd(from), ymd(to), daysKey.split(",").map(Number), controller.signal)
      .then((list) => {
        setOffline(false);
        setError(null);
        setEvents(list.filter(notOver));
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof NetworkError) setOffline(true);
        else setError(err instanceof Error ? err.message : String(err));
      });
    return () => controller.abort();
  }, [weeks, daysKey]);

  const setFilter = (next: EventFilter) => {
    setFilterState(next);
    void setPref(FILTER_PREF, next);
  };

  const savedIds = new Set(saved.map((s) => s.event.id));
  const loading = !offline && !error && (filter === null || events === null);
  // Until ChurchTools has answered (poor connection, server error), the saved events are listed: they open anyway.
  const showSaved = offline || events === null;
  const available = showSaved
    ? saved.filter((s) => s.songs > 0 && notOver(s.event))
    : events.map(({ songs, ...event }) => ({ event, songs }));
  // Offline there is no filter button, so everything saved is listed. Otherwise the filter applies here too: it hides
  // a weekday at once while the list reloads, and no saved event shows up only to vanish when the list arrives.
  const list = offline ? available : available.filter(({ event }) => filter !== null && inFilter(event, filter));

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", mb: 0.5 }}>
        <Typography variant="h5" component="h2" sx={{ flex: 1, fontSize: { xs: "1.3rem", sm: "1.5rem" } }}>
          Live
        </Typography>
        {filter && !offline && (
          <Button
            variant="outlined"
            startIcon={<FilterListIcon />}
            onClick={() => setFilterOpen(true)}
            aria-haspopup="dialog"
            aria-label={t.filterLabel(filterSummary(filter, t, dateLocale))}
          >
            {filterSummary(filter, t, dateLocale)}
          </Button>
        )}
      </Box>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        {offline
          ? t.introOffline
          : showSaved && list.length > 0
            ? (loading ? t.introLoading : t.introSaved)
            : t.intro}
      </Typography>

      <UpdateReady />
      <InstallHint />

      {offline && (
        <Alert severity="info" icon={<CloudOffOutlinedIcon />} sx={{ mb: 2 }}>
          {t.offline}
        </Alert>
      )}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {!loading && !(error && showSaved) && list.length === 0 && (
        <Typography color="text.secondary" sx={{ py: 2 }}>
          {offline
            ? t.emptyOffline
            : t.empty(filter?.weeks ?? DEFAULT_FILTER.weeks)}
        </Typography>
      )}

      <Box component="nav" aria-label={t.listLabel} sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
        {list.map(({ event, songs }) => (
          <EventRow key={event.id} event={event} songs={songs} saved={savedIds.has(event.id)} />
        ))}
      </Box>

      {filter && (
        <Dialog open={filterOpen} onClose={() => setFilterOpen(false)} maxWidth="xs" fullWidth aria-labelledby="filter-title">
          <DialogTitle id="filter-title">{t.filter.title}</DialogTitle>
          <DialogContent>
            <Typography variant="subtitle2" component="h3" id="filter-days" sx={{ mb: 1 }}>{t.filter.weekdays}</Typography>
            <ToggleButtonGroup
              aria-labelledby="filter-days"
              value={filter.days}
              onChange={(_, days: number[]) => { if (days.length) setFilter({ ...filter, days }); }}
              size="small"
              fullWidth
              color="primary"
            >
              {WEEKDAY_ORDER.map((d) => (
                <ToggleButton key={d} value={d} aria-label={dayName(d, "EEEE", dateLocale)} sx={{ px: 0 }}>
                  {dayName(d, "EEEEEE", dateLocale)}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <Button
              size="small"
              onClick={() => setFilter({ ...filter, days: ALL_DAYS })}
              disabled={filter.days.length === 7}
              sx={{ mt: 0.5 }}
            >
              {t.filter.allDays}
            </Button>
            <Typography variant="subtitle2" component="h3" id="filter-weeks" sx={{ mt: 2, mb: 1 }}>{t.filter.weeksAhead}</Typography>
            <ToggleButtonGroup
              aria-labelledby="filter-weeks"
              value={filter.weeks}
              exclusive
              onChange={(_, w: number | null) => { if (w) setFilter({ ...filter, weeks: w }); }}
              size="small"
              fullWidth
              color="primary"
            >
              {WEEK_CHOICES.map((w) => <ToggleButton key={w} value={w}>{w}</ToggleButton>)}
            </ToggleButtonGroup>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setFilter(DEFAULT_FILTER)}>{t.filter.reset}</Button>
            <Button variant="contained" onClick={() => setFilterOpen(false)}>{t.filter.done}</Button>
          </DialogActions>
        </Dialog>
      )}
    </Box>
  );
}
