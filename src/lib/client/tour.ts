// Which parts of the guided tour a person has seen on this device (a shared tablet keeps this per person). Every page
// has its own short part, shown the first time the page is opened. Skipping one part skips them all.

import { getPref, setPref } from "./liveStore";
import type { TourName } from "./tourSteps";

/** Raise the number to show the tour to everyone again. */
const prefKey = (userId: number) => `tour-v1:${userId}`;

interface TourState {
  skipped: boolean;
  seen: TourName[];
}
const FRESH: TourState = { skipped: false, seen: [] };

const load = (userId: number) => getPref<TourState>(prefKey(userId), FRESH);

export async function isTourDue(userId: number, name: TourName): Promise<boolean> {
  const { skipped, seen } = await load(userId);
  return !skipped && !seen.includes(name);
}

export async function markTourSeen(userId: number, name: TourName): Promise<void> {
  const { skipped, seen } = await load(userId);
  await setPref(prefKey(userId), { skipped, seen: [...new Set([...seen, name])] });
}

export async function skipTour(userId: number): Promise<void> {
  await setPref(prefKey(userId), { ...(await load(userId)), skipped: true });
}

/** From the beginning, on every page. */
export async function resetTour(userId: number): Promise<void> {
  await setPref(prefKey(userId), FRESH);
}

/** The tour is on screen: the keyboard belongs to it (driver.js marks the page while it shows a step). */
export const isTourOpen = () => document.body.classList.contains("driver-active");
