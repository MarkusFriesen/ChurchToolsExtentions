// The click tracks of a prepared event: fetched from the church's online ClickTrack as the person who downloads the
// event sees them, and handed to the ClickTrack on this computer, which plays them at church. Server to server, so
// nobody has to open the online ClickTrack here.
//
// The online ClickTrack is sent the person's ChurchTools session, for this one request: only to the configured address,
// only the cookies that belong to ChurchTools, and never on to where it may redirect. They are never logged.

import type { CookieJar } from 'tough-cookie';
import type { TracksResult } from '@/lib/liveTypes';
import { getClickTrackOnlineUrl, getConfig, getCueSecret, getHubClickTrackUrl } from '../config';
import { isObject } from '../raw';
import { readLimited } from '../readLimited';

/** What ClickTrack's own page allows, too: it asks ChurchTools for the agenda and the lyrics first. */
const FETCH_TIMEOUT_MS = 45_000;
const HEALTH_TIMEOUT_MS = 10_000;
const HAND_OVER_TIMEOUT_MS = 5_000;
/** The most that ClickTrack takes. */
const MAX_BYTES = 4 * 1024 * 1024;

type Fetched = { setlist: Uint8Array<ArrayBuffer> } | { failed: Exclude<TracksResult, 'saved' | 'notTaken'> };

/** How many songs the setlist of the event has; null if it is none. The ClickTrack that gets it checks the rest. */
function songsIn(bytes: Uint8Array, eventId: number): number | null {
  try {
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!isObject(body) || !isObject(body.event) || body.event.id !== eventId) return null;
    return Array.isArray(body.songs) ? body.songs.length : null;
  } catch {
    return null;
  }
}

/**
 * Whether a ClickTrack answers there: asked before it gets the session, as a mistyped address may be somebody else's.
 * Any answer but this one is another service, or the proxy in front of a ClickTrack that is down.
 */
async function isClickTrack(online: string): Promise<boolean> {
  const res = await fetch(`${online}/api/health`, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
  });
  const answer: unknown = res.ok ? await res.json().catch(() => null) : null;
  return isObject(answer) && answer.ok === true;
}

async function fetchSetlist(online: string, jar: CookieJar, eventId: number): Promise<Fetched> {
  const cookies = jar.getCookieStringSync(`${getConfig().churchToolsUrl}/`);
  if (!cookies) return { failed: 'refused' };
  if (!(await isClickTrack(online))) {
    console.error('[hub] no ClickTrack answers at the address of the online one');
    return { failed: 'unreachable' };
  }
  const res = await fetch(`${online}/api/eventsong/setlist/${eventId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ cookies }),
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    await res.body?.cancel();
    console.error(`[hub] the online ClickTrack answered ${res.status} for event ${eventId}`);
    // a ClickTrack that does not have the route yet
    if (res.status === 404) return { failed: 'tooOld' };
    return { failed: res.status < 500 ? 'refused' : 'unreachable' };
  }
  const setlist = await readLimited(res, MAX_BYTES);
  const songs = setlist && songsIn(setlist, eventId);
  if (setlist && songs) return { setlist };
  console.error(`[hub] the online ClickTrack gave no usable setlist for event ${eventId}`);
  // the event has songs, or it would not be saved: the person may not see them there
  return { failed: songs === 0 ? 'refused' : 'unreachable' };
}

async function handOver(
  hub: string, secret: string, eventId: number, setlist: Uint8Array<ArrayBuffer>,
): Promise<boolean> {
  const res = await fetch(`${hub}/api/hub/setlist/${eventId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
    body: setlist,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(HAND_OVER_TIMEOUT_MS),
  });
  await res.body?.cancel();
  if (!res.ok) console.error(`[hub] ClickTrack on this computer answered ${res.status} for event ${eventId}`);
  return res.ok;
}

/** What went wrong, without anything of the request. */
const reason = (err: unknown) => (err instanceof Error ? err.message : 'unknown error');

/**
 * Brings the click tracks of an event to this computer. Never throws, as the chord sheets are saved already; what the
 * ClickTrack here has of the event stays when nothing newer comes. undefined: not set up.
 */
export async function bringClickTracks(jar: CookieJar, eventId: number): Promise<TracksResult | undefined> {
  const online = getClickTrackOnlineUrl();
  const hub = getHubClickTrackUrl();
  const secret = getCueSecret();
  if (!online || !hub || !secret) return undefined;

  let fetched: Fetched;
  try {
    fetched = await fetchSetlist(online, jar, eventId);
  } catch (err) {
    console.error(`[hub] the online ClickTrack is not reachable: ${reason(err)}`);
    return 'unreachable';
  }
  if ('failed' in fetched) return fetched.failed;
  try {
    return (await handOver(hub, secret, eventId, fetched.setlist)) ? 'saved' : 'notTaken';
  } catch (err) {
    console.error(`[hub] ClickTrack on this computer is not reachable: ${reason(err)}`);
    return 'notTaken';
  }
}
