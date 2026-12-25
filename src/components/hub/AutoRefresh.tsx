"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Keeps a server-rendered page current: another network, more devices. */
export default function AutoRefresh({ everyMs }: { everyMs: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(timer);
  }, [router, everyMs]);
  return null;
}
