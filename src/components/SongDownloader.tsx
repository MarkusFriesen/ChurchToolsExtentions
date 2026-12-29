"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import { addMonths, startOfDay, startOfMonth } from "date-fns";
import Calendar from "@/components/Calendar";
import EventSelector from "@/components/EventSelector";
import SongSelector from "@/components/SongSelector";
import Tour from "@/components/tour/Tour";
import { useMonthEvents } from "@/hooks/useMonthEvents";
import {
  dayKey,
  daysWithEvents as computeDaysWithEvents,
  eventsOnDay,
  monthKey,
  nextEventDay,
  parseDayKey,
} from "@/lib/client/dates";

/** If the song list starts below this share of the viewport height, selecting an event scrolls to it. */
const MAX_SONGS_TOP_RATIO = 0.6;

export default function SongDownloader() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const dayParam = searchParams.get("day");
  const eventParam = searchParams.get("event");
  const selectedEventId = eventParam && /^\d+$/.test(eventParam) ? Number(eventParam) : null;

  // Selected day: the `day` param (local `YYYY-MM-DD`) or today.
  const selectedDay = useMemo(
    () => parseDayKey(dayParam) ?? startOfDay(new Date()),
    [dayParam],
  );
  const selectedDayKey = dayKey(selectedDay);
  const selectedMonthKey = monthKey(selectedDay);

  // The month shown in the calendar. Follows the selected day when that moves to another
  // month (e.g. browser back/forward) and is changed by the calendar navigation.
  const [visibleMonth, setVisibleMonth] = useState(() => startOfMonth(selectedDay));
  const [syncedMonthKey, setSyncedMonthKey] = useState(selectedMonthKey);
  if (syncedMonthKey !== selectedMonthKey) {
    setSyncedMonthKey(selectedMonthKey);
    setVisibleMonth(startOfMonth(selectedDay));
  }
  const visibleMonthKey = monthKey(visibleMonth);

  const calendarData = useMonthEvents(visibleMonthKey);
  // Only needed when the selected day is outside the visible month.
  const otherMonthData = useMonthEvents(
    selectedMonthKey === visibleMonthKey ? null : selectedMonthKey,
  );
  const dayData = selectedMonthKey === visibleMonthKey ? calendarData : otherMonthData;

  const daysWithEvents = useMemo(
    () => computeDaysWithEvents(calendarData.events),
    [calendarData.events],
  );
  const dayEvents = useMemo(
    () => eventsOnDay(dayData.events, selectedDayKey),
    [dayData.events, selectedDayKey],
  );

  // A day without events leads on to the next one that has some, in this month or the next.
  const emptyDay = !dayData.loading && !dayData.error && dayEvents.length === 0;
  const nextInMonth = emptyDay ? nextEventDay(dayData.events, selectedDayKey) : null;
  const followingMonth = useMonthEvents(emptyDay && !nextInMonth ? monthKey(addMonths(selectedDay, 1)) : null);
  const nextDay = emptyDay ? (nextInMonth ?? nextEventDay(followingMonth.events, selectedDayKey)) : null;

  // After the user picks an event, scroll the song list into view once it has loaded –
  // but only if it isn't visible yet (e.g. on phones it sits below calendar and events).
  const songsRef = useRef<HTMLDivElement>(null);
  const revealPending = useRef(false);

  const revealSongs = useCallback(() => {
    const el = songsRef.current;
    if (!el) return;
    if (el.getBoundingClientRect().top <= window.innerHeight * MAX_SONGS_TOP_RATIO) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }, []);

  const handleSongsLoaded = useCallback(() => {
    if (!revealPending.current) return;
    revealPending.current = false;
    revealSongs();
  }, [revealSongs]);

  function selectEvent(id: number) {
    if (id === selectedEventId) {
      revealSongs(); // already loaded, nothing will change
      return;
    }
    revealPending.current = true;
    updateParams({ day: selectedDayKey, event: String(id) });
  }

  function updateParams(patch: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) params.delete(key);
      else params.set(key, value);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <Grid container spacing={{ xs: 2, md: 3 }}>
      <Tour name="download" />
      <Tour name="songs" />
      <Grid size={{ xs: 12, md: 4 }}>
        <Calendar
          value={selectedDay}
          daysWithEvents={daysWithEvents}
          loading={calendarData.loading}
          error={calendarData.error}
          onSelectDay={(day) => updateParams({ day: dayKey(day), event: null })}
          onMonthChange={(month) => setVisibleMonth(startOfMonth(month))}
        />
      </Grid>
      <Grid size={{ xs: 12, md: 8 }}>
        <EventSelector
          day={selectedDay}
          events={dayEvents}
          loading={dayData.loading}
          error={dayData.error}
          selectedEventId={selectedEventId}
          onSelect={selectEvent}
          nextDay={parseDayKey(nextDay)}
          onSelectDay={(day) => updateParams({ day: dayKey(day), event: null })}
        />
      </Grid>
      <Grid size={12}>
        {/* scroll margin keeps the list top clear of the sticky 64px header */}
        <Box ref={songsRef} sx={{ scrollMarginTop: "80px" }}>
          <SongSelector eventId={selectedEventId} onLoaded={handleSongsLoaded} />
        </Box>
      </Grid>
    </Grid>
  );
}
