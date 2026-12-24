"use client";

import { useCallback, useEffect, useState } from "react";
import { getPref, setPref } from "@/lib/client/liveStore";

/** A preference kept on this device (IndexedDB); `fallback` until it is read, or when there is none. */
export function useDevicePref<T extends string | number | boolean>(key: string, fallback: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(fallback);
  useEffect(() => { void getPref<T>(key, fallback).then(setValue); }, [key, fallback]);

  const change = useCallback((next: T) => {
    setValue(next);
    void setPref(key, next);
  }, [key]);

  return [value, change];
}
