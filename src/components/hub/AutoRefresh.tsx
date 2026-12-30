"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Keeps a server-rendered page current: another network, more devices. */
export default function AutoRefresh({ everyMs }: { everyMs: number }) {
  const router = useRouter();
  useEffect(() => {
    let gone = false;
    const timer = setInterval(async () => {
      // while the server restarts, a refresh would leave the page for an error of the browser
      const up = await fetch("/api/health", { cache: "no-store" }).then((res) => res.ok, () => false);
      if (up && !gone) router.refresh();
    }, everyMs);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [router, everyMs]);
  return null;
}
