"use client";

import { useEffect, useState } from "react";
import { addDays } from "date-fns";
import { fetchLiveEvents, NetworkError } from "@/lib/client/api";
import { DEFAULT_FILTER, EVERYTHING, inFilter, notOver, ymd, type EventFilter } from "@/lib/client/eventFilter";
import { getPref, listSavedSetlists, setPref } from "@/lib/client/liveStore";
import type { LiveEvent } from "@/lib/liveTypes";
import { errorMessage } from "@/lib/errorMessage";

/** The list starts this many days before today (an evening service is still there the next morning). */
const DAYS_BACK = 1;
const FILTER_PREF = "eventsFilter";

export interface ListedEvent { event: Omit<LiveEvent, "songs">; songs: number }

export type EventListState = ReturnType<typeof useEventList>;

interface EventListOptions {
  /** Without a connection, the events saved on the device are listed. */
  offline: boolean;
  /** Without the filter. */
  all?: boolean;
  /** Also in the offline hub the events of ChurchTools, not the prepared ones. */
  fromChurchTools?: boolean;
  /** Asks for nothing and lists nothing, e.g. while nobody is signed in. */
  paused?: boolean;
}

/** The upcoming events with songs, as filtered on this device (one filter for all lists). */
export function useEventList({
  offline: listSaved, all = false, fromChurchTools = false, paused = false,
}: EventListOptions) {
  const [chosen, setFilterState] = useState<EventFilter | null>(null);
  const [events, setEvents] = useState<LiveEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [saved, setSaved] = useState<ListedEvent[]>([]);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    void getPref<EventFilter>(FILTER_PREF, DEFAULT_FILTER).then((f) => setFilterState({ ...DEFAULT_FILTER, ...f }));
    if (!listSaved) return;
    void listSavedSetlists().then((list) => setSaved(list.map((s) => ({ event: s.event, songs: s.songs.length }))));
  }, [listSaved]);

  const filter = all ? EVERYTHING : chosen;
  const weeks = filter?.weeks;
  const daysKey = filter ? [...filter.days].sort().join(",") : undefined;
  useEffect(() => {
    if (!weeks || !daysKey || paused) return;
    const controller = new AbortController();
    const from = addDays(new Date(), -DAYS_BACK);
    const to = addDays(new Date(), weeks * 7);
    const days = daysKey.split(",").map(Number);
    fetchLiveEvents({ from: ymd(from), to: ymd(to), days, fromChurchTools }, controller.signal)
      .then((list) => {
        setOffline(false);
        setError(null);
        setEvents(list);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (listSaved && err instanceof NetworkError) setOffline(true);
        else setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [weeks, daysKey, listSaved, fromChurchTools, paused, tries]);

  const setFilter = (next: EventFilter) => {
    setFilterState(next);
    void setPref(FILTER_PREF, next);
  };

  // Until ChurchTools has answered (poor connection, server error), the saved events are listed: they open anyway.
  const showSaved = offline || events === null;
  const available: ListedEvent[] = showSaved
    ? saved.filter((s) => s.songs > 0 && notOver(s.event))
    : events.filter(notOver).map(({ songs, ...event }) => ({ event, songs }));
  // Offline there is no filter button, so everything saved is listed. Otherwise the filter applies here too: it hides
  // a weekday at once while the list reloads, and no saved event shows up only to vanish when the list arrives.
  const filtered = offline ? available : available.filter(({ event }) => filter !== null && inFilter(event, filter));

  return {
    list: paused ? [] : filtered,
    filter,
    /** The filter can be changed. */
    canFilter: !all && !offline && !paused,
    setFilter,
    error: paused ? null : error,
    retry: () => {
      setError(null);
      setTries((n) => n + 1);
    },
    offline,
    loading: !paused && !offline && !error && (filter === null || events === null),
    /** The list is of the saved events, not of ChurchTools. */
    showSaved,
    savedIds: new Set(saved.map((s) => s.event.id)),
  };
}
