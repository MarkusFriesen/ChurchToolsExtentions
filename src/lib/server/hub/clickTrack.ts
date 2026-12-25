// ClickTrack in a browser on the hub computer: its page comes from another origin (it is an installed app of its own)
// and calls the hub at http://localhost, as there is no internet and so no ClickTrack server. It has no secret. What
// lets it in is that the request comes from this computer, and from a page of an origin in HUB_CUE_ORIGINS.

import { getHubCueOrigins, isHubMode } from '../config';
import { HttpError, handleRoute } from '../http';
import { isLoopback } from './peer';

/** The browser asks again this often whether it may call (seconds). */
const PREFLIGHT_MAX_AGE = 600;

function allowedOrigin(request: Request): string | null {
  const origin = request.headers.get('origin');
  return origin && getHubCueOrigins().includes(origin) ? origin : null;
}

/** Throws 403 unless a page of an allowed origin calls, in a browser on the hub computer. */
export function requireClickTrackPage(request: Request): void {
  if (!isLoopback(request.headers) || !allowedOrigin(request)) throw new HttpError(403, 'Origin or device not allowed');
}

/**
 * Runs a route body like handleRoute. In hub mode a page of an allowed origin may read the response, also an error.
 * `methods`: all methods of the route.
 */
export async function handleCrossOrigin(
  request: Request, methods: string, fn: () => Promise<Response>,
): Promise<Response> {
  const response = await handleRoute(fn);
  if (!isHubMode()) return response;
  response.headers.append('Vary', 'Origin');
  const origin = allowedOrigin(request);
  if (!origin) return response;
  response.headers.set('Access-Control-Allow-Origin', origin);
  response.headers.set('Access-Control-Allow-Methods', methods);
  response.headers.set('Access-Control-Allow-Headers', 'content-type');
  response.headers.set('Access-Control-Allow-Private-Network', 'true');
  response.headers.set('Access-Control-Max-Age', String(PREFLIGHT_MAX_AGE));
  return response;
}

/** Answers the question a browser asks before it lets a page call another origin (preflight). */
export function preflight(request: Request, methods: string): Promise<Response> {
  return handleCrossOrigin(request, methods, async () => {
    requireClickTrackPage(request);
    return new Response(null, { status: 204 });
  });
}

// on globalThis: routes and pages are separate bundles
const store = globalThis as typeof globalThis & { __hubLastCueAt?: number };

export const noteCue = (): void => { store.__hubLastCueAt = Date.now(); };
/** When the last cue arrived since the start (epoch ms), for the hub page. */
export const lastCueAt = (): number | null => store.__hubLastCueAt ?? null;
