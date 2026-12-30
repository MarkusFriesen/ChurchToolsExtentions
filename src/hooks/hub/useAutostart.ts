"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setAutostart } from "@/lib/client/hubApi";
import { errorMessage } from "@/lib/errorMessage";

/** The switch for starting with the computer. `real`: how it is now, from the server with each refresh of the page. */
export function useAutostart(real: boolean | null) {
  const router = useRouter();
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startTransition] = useTransition();

  async function set(on: boolean) {
    setWanted(on);
    setError(null);
    try {
      await setAutostart(on);
    } catch (err) {
      setError(errorMessage(err));
    }
    // both at once, so that the switch does not jump back in between
    startTransition(() => {
      setWanted(null);
      router.refresh();
    });
  }

  return { on: wanted ?? real, working: wanted !== null || refreshing, error, set: (on: boolean) => void set(on) };
}
