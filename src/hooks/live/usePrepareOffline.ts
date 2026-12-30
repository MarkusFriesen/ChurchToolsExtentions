"use client";

import { useState } from "react";
import { prepareOffline } from "@/lib/client/api";
import { errorMessage } from "@/lib/errorMessage";
import type { OfflineCopy } from "@/lib/liveTypes";

export interface OfflineState {
  copy?: OfflineCopy;
  working: boolean;
  error?: string;
  prepare: () => void;
}

/**
 * Saves events on the server's computer for the offline hub. `known`: the copies the server has told of; `onSaved` is
 * called after each new one. Returns the state of an event by its id.
 */
export function usePrepareOffline(known: OfflineCopy[], onSaved?: () => void): (eventId: number) => OfflineState {
  const [made, setMade] = useState<Record<number, OfflineCopy | undefined>>({});
  const [working, setWorking] = useState<ReadonlySet<number>>(new Set());
  const [errors, setErrors] = useState<Record<number, string | undefined>>({});

  async function prepare(eventId: number) {
    setWorking((ids) => new Set(ids).add(eventId));
    setErrors((all) => ({ ...all, [eventId]: undefined }));
    try {
      const copy = await prepareOffline(eventId);
      setMade((all) => ({ ...all, [eventId]: copy }));
      onSaved?.();
    } catch (err) {
      setErrors((all) => ({ ...all, [eventId]: errorMessage(err) }));
    } finally {
      setWorking((ids) => new Set([...ids].filter((id) => id !== eventId)));
    }
  }

  return (eventId) => {
    const told = known.find((c) => c.id === eventId);
    const own = made[eventId];
    return {
      // another window may have saved it again since
      copy: own && told && told.savedAt > own.savedAt ? told : own ?? told,
      working: working.has(eventId),
      error: errors[eventId],
      prepare: () => void prepare(eventId),
    };
  };
}
