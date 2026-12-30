import { useSyncExternalStore } from "react";

// Songs Hub was turned off from this browser: the server is gone, and so is the reason to ask it anything. Other tabs
// hear of it, too. It is kept for a reload of the tab: only the service worker answers that, with the Live page.

const KEY = "songs-hub-off";

/** null on the server, and in a browser that refuses it. */
function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

let off = (storage()?.getItem(KEY) ?? null) !== null;
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(KEY);

function set(value: boolean) {
  off = value;
  if (off) storage()?.setItem(KEY, "1");
  else storage()?.removeItem(KEY);
  listeners.forEach((listener) => listener());
}
if (channel) channel.onmessage = () => set(true);
// it may have been started again since
if (off) void fetch("/api/health", { cache: "no-store" }).then((res) => { if (res.ok) set(false); }, () => undefined);

export function announceOff(): void {
  set(true);
  channel?.postMessage("off");
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const isTurnedOff = (): boolean => off;
export const useTurnedOff = (): boolean => useSyncExternalStore(subscribe, isTurnedOff, () => false);
