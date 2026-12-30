"use client";

import { useCallback, useSyncExternalStore } from "react";

type Permission = NotificationPermission | "unsupported";

const read = (): Permission => ("Notification" in window ? Notification.permission : "unsupported");

/** Whoever shows the permission; the browser does not tell of an answer everywhere. */
const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  let status: PermissionStatus | undefined;
  let ended = false;
  listeners.add(onChange);
  // changed in the settings of the browser
  navigator.permissions?.query({ name: "notifications" }).then((s) => {
    if (ended) return;
    status = s;
    s.addEventListener("change", onChange);
  }, () => undefined);
  return () => {
    ended = true;
    listeners.delete(onChange);
    status?.removeEventListener("change", onChange);
  };
}

/** Whether this page may raise notifications of the computer, as the browser remembers it, and the way to ask. */
export function useNotificationPermission() {
  const permission = useSyncExternalStore<Permission>(subscribe, read, () => "unsupported");
  const ask = useCallback(async () => {
    await Notification.requestPermission();
    listeners.forEach((changed) => changed());
  }, []);
  return { permission, ask };
}
