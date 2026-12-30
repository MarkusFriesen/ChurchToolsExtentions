"use client";

import { useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { saveHubAddresses, waitForRestart } from "@/lib/client/hubApi";
import { errorMessage } from "@/lib/errorMessage";
import type { AddressProblems, HubAddresses } from "@/lib/hubSettings";

/**
 * The addresses as typed and saving them. The hub restarts with new ones: the form waits for it, and then the person
 * goes on to the hub's page.
 */
export function useAddressForm(saved: HubAddresses, run: number) {
  const [values, setValues] = useState(saved);
  const [problems, setProblems] = useState<AddressProblems>({});
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "restarting">("idle");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state !== "idle") return;
    const form = event.currentTarget;
    setState("saving");
    setProblems({});
    setError(null);
    try {
      const result = await saveHubAddresses(values);
      if ("problems" in result) {
        // at once: a field takes the focus only when it is enabled again
        flushSync(() => {
          setProblems(result.problems);
          setState("idle");
        });
        form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
        return;
      }
      if (result.restarts) {
        setState("restarting");
        await waitForRestart(run);
      }
      // the whole page anew: who is signed in, and what the header shows, depends on the addresses
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/hub");
    } catch (err) {
      setError(errorMessage(err));
      setState("idle");
    }
  }

  const change = (name: keyof HubAddresses, value: string) => {
    setValues((all) => ({ ...all, [name]: value }));
    setProblems((all) => ({ ...all, [name]: undefined }));
  };
  return { values, change, problems, error, state, onSubmit };
}
