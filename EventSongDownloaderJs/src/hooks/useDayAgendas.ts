"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchAgenda } from "@/lib/client/api";
import type { Agenda, CtEvent } from "@/lib/types";

export interface DayAgenda {
  event: CtEvent;
  /** undefined = still loading, null = the event has no agenda. */
  agenda: Agenda | null | undefined;
  /** Number of planned songs in the agenda. */
  songCount: number;
  error: string | null;
}

interface AgendaResult {
  agenda: Agenda | null;
  error: string | null;
}

interface Loaded {
  key: string;
  byId: Map<number, AgendaResult>;
}

/** Loads the agendas of the given events (the events of one day) in parallel. */
export function useDayAgendas(events: CtEvent[]) {
  const key = events.map((e) => e.id).join(",");
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const ids = key.split(",").map(Number);

    Promise.all(
      ids.map((id) =>
        fetchAgenda(id, controller.signal).then(
          (agenda): [number, AgendaResult] => [id, { agenda, error: null }],
          (err: unknown): [number, AgendaResult] => [
            id,
            { agenda: null, error: err instanceof Error ? err.message : String(err) },
          ],
        ),
      ),
    ).then((entries) => {
      if (!controller.signal.aborted) setLoaded({ key, byId: new Map(entries) });
    });

    return () => controller.abort();
  }, [key]);

  const current = loaded?.key === key ? loaded : null;
  const items = useMemo<DayAgenda[]>(
    () =>
      events.map((event) => {
        const entry = current?.byId.get(event.id);
        const agenda = entry ? entry.agenda : undefined;
        return {
          event,
          agenda,
          songCount: agenda?.items.filter((i) => i.type === "song" && i.song).length ?? 0,
          error: entry?.error ?? null,
        };
      }),
    [events, current],
  );

  return { items, loading: key !== "" && current === null };
}
