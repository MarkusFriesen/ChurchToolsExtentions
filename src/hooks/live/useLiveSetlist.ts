"use client";

import { useEffect, useState } from "react";
import { fetchLiveSetlist, NetworkError } from "@/lib/client/api";
import { loadSavedSetlist, saveSetlist } from "@/lib/client/liveStore";
import type { LiveSetlist } from "@/lib/liveTypes";
import { errorMessage } from "@/lib/errorMessage";

export type LoadedSetlist =
  | { state: "loading" }
  | { state: "ready"; setlist: LiveSetlist; offline: boolean }
  /** `message` missing: offline, and the event is not saved on the device. */
  | { state: "error"; message?: string };

/** An event's setlist: the saved copy first (opens at once, also offline), then the current state from ChurchTools. */
export function useLiveSetlist(eventId: number): LoadedSetlist {
  const [loaded, setLoaded] = useState<LoadedSetlist>({ state: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    let hasSaved = false;
    void loadSavedSetlist(eventId).then((saved) => {
      if (saved && !controller.signal.aborted) {
        hasSaved = true;
        setLoaded((l) => (l.state === "ready" ? l : { state: "ready", setlist: saved, offline: false }));
      }
    });
    fetchLiveSetlist(eventId, controller.signal)
      .then((setlist) => {
        setLoaded({ state: "ready", setlist, offline: false });
        void saveSetlist(setlist);
      })
      .catch(async (err: unknown) => {
        if (controller.signal.aborted) return;
        const saved = hasSaved ? null : await loadSavedSetlist(eventId);
        if (err instanceof NetworkError) {
          setLoaded((l) => {
            if (l.state === "ready") return { ...l, offline: true };
            return saved ? { state: "ready", setlist: saved, offline: true } : { state: "error" };
          });
        } else {
          const message = errorMessage(err);
          setLoaded((l) => (l.state === "ready" ? l : { state: "error", message }));
        }
      });
    return () => controller.abort();
  }, [eventId]);

  return loaded;
}
