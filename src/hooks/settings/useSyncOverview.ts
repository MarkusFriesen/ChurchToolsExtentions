"use client";

import { useCallback, useEffect, useState } from "react";
import type { SyncOverview } from "@/lib/syncTypes";
import { fetchSyncOverview } from "@/lib/client/syncApi";
import { errorMessage } from "@/lib/errorMessage";

const POLL_MS = 1000;

/** Loads the sync overview and polls it every second while a job is running. */
export function useSyncOverview() {
  const [overview, setOverview] = useState<SyncOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const running = overview?.job?.status === "running";

  useEffect(() => {
    const controller = new AbortController();
    fetchSyncOverview(controller.signal)
      .then((next) => {
        setOverview(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [tick]);

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setTick((t) => t + 1), POLL_MS);
    return () => clearTimeout(timer);
  }, [running, overview]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  return { overview, setOverview, error, refresh, running };
}
