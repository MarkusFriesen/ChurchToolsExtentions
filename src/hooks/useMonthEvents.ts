"use client";

import { useEffect, useState } from "react";
import { fetchEvents } from "@/lib/client/api";
import { paddedMonthRange, parseMonthKey } from "@/lib/client/dates";
import type { CtEvent } from "@/lib/types";
import { errorMessage } from "@/lib/errorMessage";

interface MonthResult {
  key: string;
  events: CtEvent[];
  error: string | null;
}

const NO_EVENTS: CtEvent[] = [];

/**
 * Loads the events around the given month (`YYYY-MM`). Pass null to skip.
 * Results of stale requests are discarded.
 */
export function useMonthEvents(key: string | null) {
  const [result, setResult] = useState<MonthResult | null>(null);

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const { from, to } = paddedMonthRange(parseMonthKey(key));

    fetchEvents(from, to, controller.signal)
      .then((events) => setResult({ key, events, error: null }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setResult({
          key,
          events: NO_EVENTS,
          error: errorMessage(err),
        });
      });

    return () => controller.abort();
  }, [key]);

  const current = key && result?.key === key ? result : null;
  return {
    events: current?.events ?? NO_EVENTS,
    error: current?.error ?? null,
    loading: key !== null && current === null,
  };
}
