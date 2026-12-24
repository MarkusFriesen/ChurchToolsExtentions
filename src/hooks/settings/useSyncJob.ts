"use client";

import { useState } from "react";
import { cancelSyncJob, startSyncJob } from "@/lib/client/syncApi";
import { errorMessage } from "@/lib/errorMessage";
import type { SyncJobKind, SyncOverview } from "@/lib/syncTypes";

/** Starts and cancels the synchronization. */
export function useSyncJob(setOverview: (o: SyncOverview) => void, refresh: () => void) {
  /** The request is on its way (not the job itself). */
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(kind: SyncJobKind) {
    setBusy(true);
    setError(null);
    try {
      setOverview(await startSyncJob(kind));
    } catch (err) {
      setError(errorMessage(err));
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    try {
      setOverview(await cancelSyncJob());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, start, cancel };
}
