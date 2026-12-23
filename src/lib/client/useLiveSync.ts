"use client";

// Live sync on the device: listens to the event's sync stream (Server-Sent Events, see
// src/app/api/live/sync/[id]/route.ts) while "Sync pages" is on, and reports this device's page turns
// and what it sees.

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  LiveSyncMove, LiveSyncPeer, LiveSyncPosition, LiveSyncPresence, LiveSyncView, LiveSyncViewChange,
} from "@/lib/liveTypes";

export type LiveSyncStatus = "off" | "connecting" | "live" | "offline";

interface Options {
  eventId: number;
  enabled: boolean;
  /** Another device moved (or, right after connecting, where the group is). */
  onMove: (move: LiveSyncMove, initial: boolean) => void;
  /** Whether a report is about the group's current place; a late one about an earlier place is dropped. */
  isCurrent: (view: LiveSyncView) => boolean;
}

/** After the stream gave up (e.g. the session expired), try again this much later. */
const RETRY_AFTER_CLOSE_MS = 15_000;

function newClientId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function useLiveSync({ eventId, enabled, onMove, isCurrent }: Options) {
  const [status, setStatus] = useState<LiveSyncStatus>("off");
  /** The other devices following along. */
  const [peers, setPeers] = useState<LiveSyncPeer[]>([]);
  // the same list, up to date at once: the next page turn may come before the next render
  const peersRef = useRef<LiveSyncPeer[]>([]);
  const updatePeers = useCallback((update: (peers: LiveSyncPeer[]) => LiveSyncPeer[]) => {
    peersRef.current = update(peersRef.current);
    setPeers(peersRef.current);
  }, []);
  // one id per open page: two tabs of one person are two devices
  const clientId = useRef<string>("");
  const onMoveRef = useRef(onMove);
  useEffect(() => { onMoveRef.current = onMove; }, [onMove]);
  const isCurrentRef = useRef(isCurrent);
  useEffect(() => { isCurrentRef.current = isCurrent; }, [isCurrent]);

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
        if (!move || move.from === id) return;
        updatePeers((all) => all.map((p) => (p.id === move.from ? { ...p, view: move.view } : p)));
        onMoveRef.current(move, false);
      });
      source.addEventListener("view", (e) => {
        const change = read<LiveSyncViewChange>(e);
        if (change && isCurrentRef.current(change.view)) updatePeers((all) => all.map((p) => (p.id === change.id ? { ...p, view: change.view } : p)));
      });
      source.addEventListener("presence", (e) => {
        const p = read<LiveSyncPresence>(e);
        if (!p) return;
        updatePeers((all) => p.clients.filter((c) => c.id !== id).map((c) => {
          const known = all.find((k) => k.id === c.id)?.view;
          return known && !(c.view && isCurrentRef.current(c.view)) ? { ...c, view: known } : c;
        }));
      });
    };
    connect();

    return () => {
      stopped = true;
      if (retry) clearTimeout(retry);
      source?.close();
      setStatus("off");
      updatePeers(() => []);
    };
  }, [enabled, eventId, updatePeers]);

  const post = useCallback((data: object) => {
    if (!clientId.current) return;
    void fetch(`/api/live/sync/${eventId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client: clientId.current, ...data }),
      keepalive: true,
    }).catch(() => { /* offline: the next turn tries again */ });
  }, [eventId]);

  /** Reports this device's place to the others, who follow, and what it sees there (only while connected). */
  const sendMove = useCallback((pos: LiveSyncPosition, view: LiveSyncView) => post({ ...pos, view }), [post]);
  /** Reports only what this device sees. */
  const sendView = useCallback((view: LiveSyncView) => post({ view }), [post]);

  return { status, peers, peersRef, updatePeers, sendMove, sendView };
}
