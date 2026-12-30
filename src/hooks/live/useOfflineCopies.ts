"use client";

import { useEffect, useState } from "react";
import { fetchOfflineCopies, prepareOffline } from "@/lib/client/api";
import { getPref, setPref } from "@/lib/client/liveStore";
import { errorMessage } from "@/lib/errorMessage";
import { parseHubLink } from "@/lib/hubLink";
import type { OfflineCopies, OfflineCopy } from "@/lib/liveTypes";

export interface OfflineState { copy?: OfflineCopy; working: boolean; error?: string; prepare: () => void }

/** The device keeps the hub's address: at church it may have no internet to ask the server for it. */
const HUB_LINK_PREF = "hubLink";

/**
 * What the server says about the offline hub: `stateOf` an event saved on the server's computer for it (null if none
 * can be saved there), `hubLink`, the hub's address at church (null: the server names none), and `nothingPrepared`:
 * this is the hub, and it has no event to show.
 */
export function useOfflineCopies() {
  const [answer, setCopies] = useState<OfflineCopies>({ canPrepare: false, copies: [] });
  const { canPrepare, copies, nothingPrepared = false } = answer;
  const [hubLink, setHubLink] = useState<string | null>(null);
  const [working, setWorking] = useState<ReadonlySet<number>>(new Set());
  const [errors, setErrors] = useState<Record<number, string | undefined>>({});

  useEffect(() => {
    const controller = new AbortController();
    let answered = false;
    void getPref<unknown>(HUB_LINK_PREF, null).then((saved) => {
      if (!answered && !controller.signal.aborted) setHubLink(parseHubLink(saved));
    });
    fetchOfflineCopies(controller.signal)
      .then((all) => {
        answered = true;
        const link = parseHubLink(all.hubLink);
        setCopies(all);
        setHubLink(link);
        void setPref(HUB_LINK_PREF, link);
      })
      // without an answer (offline) there is nothing to save for the hub, and the hub's address is the one kept
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  async function prepare(eventId: number) {
    setWorking((ids) => new Set(ids).add(eventId));
    setErrors((all) => ({ ...all, [eventId]: undefined }));
    try {
      const copy = await prepareOffline(eventId);
      setCopies((all) => ({ ...all, copies: [...all.copies.filter((c) => c.id !== eventId), copy] }));
    } catch (err) {
      setErrors((all) => ({ ...all, [eventId]: errorMessage(err) }));
    } finally {
      setWorking((ids) => new Set([...ids].filter((id) => id !== eventId)));
    }
  }

  return {
    hubLink,
    nothingPrepared,
    stateOf: (eventId: number): OfflineState | null => (canPrepare ? {
      copy: copies.find((c) => c.id === eventId),
      working: working.has(eventId),
      error: errors[eventId],
      prepare: () => void prepare(eventId),
    } : null),
  };
}
