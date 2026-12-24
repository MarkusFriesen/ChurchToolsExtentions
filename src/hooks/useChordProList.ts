"use client";

import { useEffect, useState } from "react";
import { fetchChordProList } from "@/lib/client/chordProApi";
import { startSyncJob } from "@/lib/client/syncApi";
import type { ChordProList } from "@/lib/chordProTypes";
import { errorMessage } from "@/lib/errorMessage";
import type { SyncOverview } from "@/lib/syncTypes";

/** The ChordPro files found for a search. */
export function useChordProList(q: string, overview: SyncOverview, setOverview: (o: SyncOverview) => void) {
  const [list, setList] = useState<ChordProList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { job, catalog } = overview;

  // again when the ChurchTools listing was reloaded
  useEffect(() => {
    const controller = new AbortController();
    fetchChordProList(q, controller.signal)
      .then((next) => { setList(next); setError(null); })
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(errorMessage(err)); });
    return () => controller.abort();
  }, [q, catalog.fetchedAt]);

  /** Loads the listing from ChurchTools again. */
  async function reload() {
    setError(null);
    try {
      setOverview(await startSyncJob("catalog"));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return { list, error: error ?? (job?.status === "error" ? job.error : null), reload };
}
