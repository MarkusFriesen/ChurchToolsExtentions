// Songs Hub: its launcher (hub/launcher) has started this server and keeps the settings. The two talk over the channel
// between parent and child process, which no other program can reach. A hub started by hand has no launcher.

import { randomBytes } from 'node:crypto';
import type { LauncherAnswers, LauncherQuestion } from '@/lib/hubSettings';
import { isHubMode } from '../config';
import { HttpError, handleRoute, isOwnPage, readJsonObject } from '../http';
import { isObject } from '../raw';
import { isLoopback } from './peer';

/** The launcher asks ChurchTools and ClickTrack at once, for up to 5 s, before it saves their addresses. */
const TIMEOUT_MS = 10_000;

type Waiting = Map<string, (answer: unknown) => void>;
// on globalThis: routes and pages are separate bundles
const store = globalThis as typeof globalThis & { __songsHubWaiting?: Waiting };

function waiting(): Waiting {
  if (store.__songsHubWaiting) return store.__songsHubWaiting;
  const map: Waiting = new Map();
  store.__songsHubWaiting = map;
  process.on('message', (message: unknown) => {
    if (!isObject(message) || typeof message.songsHub !== 'string') return;
    map.get(message.songsHub)?.(message.answer);
  });
  return map;
}

/** Whether Songs Hub runs this server. */
export const hasLauncher = (): boolean =>
  isHubMode() && process.env.HUB_LAUNCHER === '1' && typeof process.send === 'function';

/** Asks the launcher; 502 if it cannot do it or does not answer. */
export async function askLauncher<Q extends LauncherQuestion>(question: Q): Promise<LauncherAnswers[Q['ask']]> {
  const open = waiting();
  const id = randomBytes(8).toString('hex');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const answer = await new Promise<unknown>((resolve) => {
      timer = setTimeout(() => resolve(undefined), TIMEOUT_MS);
      open.set(id, resolve);
      process.send?.({ songsHub: id, ...question }, undefined, undefined, (err) => { if (err) resolve(undefined); });
    });
    if (!isObject(answer)) throw new HttpError(502, (m) => m.songsHubFailed);
    return answer as unknown as LauncherAnswers[Q['ask']];
  } finally {
    clearTimeout(timer);
    open.delete(id);
  }
}

/**
 * Throws unless a page of this app asks in a browser on the hub computer that Songs Hub runs. Whoever could change the
 * address of ChurchTools would get the passwords typed into the login, and nobody in the Wi-Fi may turn the hub off:
 * for other devices, and for names that only point at this computer, there is nothing here (404).
 */
export function requireSongsHub(request: Request): void {
  if (!hasLauncher() || !isLoopback(request.headers)) throw new HttpError(404, 'Not found');
  const readsOnly = request.method === 'GET';
  // browsers name the origin of every request that changes something
  if (!isOwnPage(request.headers) || !(readsOnly || request.headers.has('origin'))) {
    throw new HttpError(403, (m) => m.foreignOrigin);
  }
}

/** Wraps a route handler for the settings of Songs Hub. A request that changes something has a JSON object as body. */
export function withSongsHub(
  request: Request,
  handler: (body: Record<string, unknown>) => Promise<Response>,
): Promise<Response> {
  return handleRoute(async () => {
    requireSongsHub(request);
    return handler(request.method === 'GET' ? {} : await readJsonObject(request));
  });
}
