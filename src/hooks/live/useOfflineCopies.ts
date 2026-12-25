"use client";

import { useEffect, useState } from "react";
import { fetchOfflineCopies, prepareOffline } from "@/lib/client/api";
import { errorMessage } from "@/lib/errorMessage";
import type { OfflineCopies, OfflineCopy } from "@/lib/liveTypes";

export interface OfflineState { copy?: OfflineCopy; working: boolean; error?: string; prepare: () => void }

/** The events saved on the server's computer for the offline hub; null for an event if none can be saved there. */
export function useOfflineCopies(): (eventId: number) => OfflineState | null {
  const [{ canPrepare, copies }, setCopies] = useState<OfflineCopies>({ canPrepare: false, copies: [] });
  const [working, setWorking] = useState<ReadonlySet<number>>(new Set());
  const [errors, setErrors] = useState<Record<number, string | undefined>>({});

  useEffect(() => {
    const controller = new AbortController();
    // without an answer (offline) there is just nothing to offer
    fetchOfflineCopies(controller.signal).then(setCopies).catch(() => undefined);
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

  return (eventId) => (canPrepare ? {
    copy: copies.find((c) => c.id === eventId),
    working: working.has(eventId),
    error: errors[eventId],
    prepare: () => void prepare(eventId),
  } : null);
}
