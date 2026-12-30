"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const REFRESH_MS = 5_000;

/** Keeps a server-rendered page current: another network, more devices. */
export default function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    let gone = false;
    const timer = setInterval(async () => {
      // while the server restarts, a refresh would leave the page for an error of the browser
      const up = await fetch("/api/health", { cache: "no-store" }).then((res) => res.ok, () => false);
      if (up && !gone) router.refresh();
    }, REFRESH_MS);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [router]);
  return null;
}
