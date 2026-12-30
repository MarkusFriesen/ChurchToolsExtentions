// FreeShow says nothing when something is made or changed, so it is asked until it is there.

import { FreeShowError } from './client';

const WAIT_MS = 5000;
const LOOK_EVERY_MS = 150;

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs an action whose answer does not matter: it may have worked without one, which is looked at afterwards. */
export async function attempt(action: Promise<void>): Promise<void> {
  try {
    await action;
  } catch (err) {
    if (!(err instanceof FreeShowError)) throw err;
  }
}

/** What `look` finds in the end; null if it has not come in time. */
export async function waitFor<T>(look: () => Promise<T | undefined>): Promise<T | null> {
  const until = performance.now() + WAIT_MS;
  do {
    try {
      const found = await look();
      if (found !== undefined) return found;
    } catch (err) {
      if (!(err instanceof FreeShowError)) throw err;
      // busy with what is new
    }
    await sleep(LOOK_EVERY_MS);
  } while (performance.now() < until);
  return null;
}
