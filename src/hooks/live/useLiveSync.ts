"use client";

// Live sync on the device, for the song view: connected to the others (lib/client/liveSync/connection.ts) while "Sync
// pages" is on.

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveSyncMove, LiveSyncPeer, LiveSyncPosition, LiveSyncView } from "@/lib/liveTypes";
import type { StreamedCue } from "@/lib/pageCue";
import { LiveSyncConnection } from "@/lib/client/liveSync/connection";
import type { ServerClock } from "@/lib/client/liveSync/serverClock";
import type { LiveSyncState } from "@/lib/client/liveSync/state";

interface Options {
  eventId: number;
  enabled: boolean;
  /** Another device moved (or, right after connecting, where the group is). */
  onMove: (move: LiveSyncMove, initial: boolean) => void;
  /** The click track says which sections come when. `sentAt`: when it did, on the server's `clock`. */
  onCue: (cue: StreamedCue, sentAt: number, clock: ServerClock) => void;
  /** This device knows better now what time it is on the server's clock. */
  onClock: () => void;
  /** Whether a report is about the group's current place; a late one about an earlier place is dropped. */
  isCurrent: (view: LiveSyncView) => boolean;
}

const OFF: LiveSyncState = { status: "off", server: false, direct: 0, connection: 0 };

function newClientId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function useLiveSync({ eventId, enabled, onMove, onCue, onClock, isCurrent }: Options) {
  const [state, setState] = useState<LiveSyncState>(OFF);
  /** The other devices following along. */
  const [peers, setPeers] = useState<LiveSyncPeer[]>([]);
  // the same list, up to date at once: the next page turn may come before the next render
  const peersRef = useRef<LiveSyncPeer[]>([]);
  const updatePeers = useCallback((update: (peers: LiveSyncPeer[]) => LiveSyncPeer[]) => {
    peersRef.current = update(peersRef.current);
    setPeers(peersRef.current);
  }, []);
  const connection = useRef<LiveSyncConnection | null>(null);
  const onMoveRef = useRef(onMove);
  useEffect(() => { onMoveRef.current = onMove; }, [onMove]);
  const onCueRef = useRef(onCue);
  useEffect(() => { onCueRef.current = onCue; }, [onCue]);
  const onClockRef = useRef(onClock);
  useEffect(() => { onClockRef.current = onClock; }, [onClock]);
  const isCurrentRef = useRef(isCurrent);
  useEffect(() => { isCurrentRef.current = isCurrent; }, [isCurrent]);

  useEffect(() => {
    if (!enabled) return;
    // one id per connection: two tabs of one person are two devices
    const live = new LiveSyncConnection(eventId, newClientId(), {
      move: (move, initial) => {
        updatePeers((all) => all.map((p) => (p.id === move.from ? { ...p, view: move.view ?? p.view } : p)));
        onMoveRef.current(move, initial);
      },
      view: ({ id, view }) => {
        if (isCurrentRef.current(view)) updatePeers((all) => all.map((p) => (p.id === id ? { ...p, view } : p)));
      },
      cue: (cue, sentAt, clock) => onCueRef.current(cue, sentAt, clock),
      clock: () => onClockRef.current(),
      peers: (list) => updatePeers((all) => list.map((c) => {
        const known = all.find((k) => k.id === c.id)?.view;
        return known && !(c.view && isCurrentRef.current(c.view)) ? { ...c, view: known } : c;
      })),
      state: setState,
    });
    connection.current = live;
    return () => {
      live.stop();
      connection.current = null;
      setState(OFF);
      updatePeers(() => []);
    };
  }, [enabled, eventId, updatePeers]);

  /** Reports this device's place to the others, who follow, and what it sees there. */
  const sendMove = useCallback((pos: LiveSyncPosition, view: LiveSyncView) => connection.current?.move(pos, view), []);
  /** Reports only what this device sees. */
  const sendView = useCallback((view: LiveSyncView) => connection.current?.view(view), []);

  return { ...state, peers, peersRef, updatePeers, sendMove, sendView };
}
