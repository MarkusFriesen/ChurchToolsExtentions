import { useSyncExternalStore } from "react";

// Songs Hub was turned off from this browser: the server is gone, and so is the reason to ask it anything. Other tabs
// hear of it, too.

let off = false;
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("songs-hub-off");

function set() {
  off = true;
  listeners.forEach((listener) => listener());
}
if (channel) channel.onmessage = set;

export function announceOff(): void {
  set();
  channel?.postMessage("off");
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useTurnedOff = (): boolean => useSyncExternalStore(subscribe, () => off, () => false);
