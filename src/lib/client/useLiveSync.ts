"use client";

// Live sync on the device: listens to the event's sync stream (Server-Sent Events, see
// src/app/api/live/sync/[id]/route.ts) while "Seite synchronisieren" is on, and reports this device's page turns.

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveSyncMove, LiveSyncPosition, LiveSyncPresence } from "@/lib/liveTypes";

export type LiveSyncStatus = "off" | "connecting" | "live" | "offline";

interface Options {
  eventId: number;
  enabled: boolean;
  /** Another device moved (or, right after connecting, where the group is). */
  onMove: (move: LiveSyncMove, initial: boolean) => void;
}

/** After the stream gave up (e.g. the session expired), try again this much later. */
const RETRY_AFTER_CLOSE_MS = 15_000;

function newClientId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function useLiveSync({ eventId, enabled, onMove }: Options) {
  const [status, setStatus] = useState<LiveSyncStatus>("off");
  const [others, setOthers] = useState<string[]>([]);
  // one id per open page: two tabs of one person are two devices
  const clientId = useRef<string>("");
  const onMoveRef = useRef(onMove);
  useEffect(() => { onMoveRef.current = onMove; }, [onMove]);

  useEffect(() => {
    if (!enabled) return;
    if (!clientId.current) clientId.current = newClientId();
    const id = clientId.current;
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;

    const connect = () => {
      setStatus("connecting");
      source = new EventSource(`/api/live/sync/${eventId}?client=${encodeURIComponent(id)}`);
      source.onopen = () => setStatus("live");
      source.onerror = () => {
        if (stopped || !source) return;
        if (source.readyState === EventSource.CLOSED) {
          // the browser gave up (e.g. 401): try again later ourselves
          setStatus("offline");
          source = null;
          retry = setTimeout(connect, RETRY_AFTER_CLOSE_MS);
        } else {
          setStatus(navigator.onLine === false ? "offline" : "connecting");
        }
      };
      const read = <T,>(e: Event): T | null => {
        try { return JSON.parse((e as MessageEvent<string>).data) as T; } catch { return null; }
      };
      source.addEventListener("state", (e) => {
        const move = read<LiveSyncMove>(e);
        if (move && move.from !== id) onMoveRef.current(move, true);
      });
      source.addEventListener("move", (e) => {
        const move = read<LiveSyncMove>(e);
        if (move && move.from !== id) onMoveRef.current(move, false);
      });
      source.addEventListener("presence", (e) => {
        const p = read<LiveSyncPresence>(e);
        if (p) setOthers(p.clients.filter((c) => c.id !== id).map((c) => c.name));
      });
    };
    connect();

    return () => {
      stopped = true;
      if (retry) clearTimeout(retry);
      source?.close();
      setStatus("off");
      setOthers([]);
    };
  }, [enabled, eventId]);

  /** Reports this device's place to the others (only while connected). */
  const send = useCallback((pos: LiveSyncPosition) => {
    if (!clientId.current) return;
    void fetch(`/api/live/sync/${eventId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client: clientId.current, ...pos }),
      keepalive: true,
    }).catch(() => { /* offline: the next turn tries again */ });
  }, [eventId]);

  return { status, others, send };
}
