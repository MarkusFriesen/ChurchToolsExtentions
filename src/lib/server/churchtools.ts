import { ChurchToolsClient } from '@churchtools/churchtools-client';
import { wrapper } from 'axios-cookiejar-support';
import { CookieJar, type SerializedCookie } from 'tough-cookie';
import type { AxiosResponse } from 'axios';
import { getConfig } from './config';

const REQUEST_TIMEOUT_MS = 20_000;
const EVENTS_PAGE_SIZE = 100;
const EVENTS_MAX_PAGES = 20;

// --- cookie jar (de)serialization -----------------------------------------

/** Only the fields needed to send the cookies back; keeps the session cookie small. */
const KEPT_COOKIE_FIELDS = ['key', 'value', 'domain', 'path', 'expires', 'maxAge', 'secure', 'httpOnly', 'hostOnly'] as const;

export function serializeJar(jar: CookieJar): string {
  const cookies = (jar.serializeSync()?.cookies ?? []).map((cookie) => {
    const slim: Record<string, unknown> = {};
    for (const field of KEPT_COOKIE_FIELDS) {
      if (cookie[field] !== undefined && cookie[field] !== null) slim[field] = cookie[field];
    }
    return slim;
  });
  return JSON.stringify(cookies);
}

export function deserializeJar(serialized?: string): CookieJar {
  if (!serialized) return new CookieJar();
  try {
    const cookies = JSON.parse(serialized) as SerializedCookie[];
    return CookieJar.deserializeSync({
      version: 'tough-cookie@6',
      storeType: 'MemoryCookieStore',
      rejectPublicSuffixes: true,
      cookies,
    });
  } catch {
    return new CookieJar(); // corrupt data: behave like a logged-out session
  }
}

// --- client -----------------------------------------------------------------

/** Creates a fresh client + cookie jar. Never share these between requests/users. */
export function createChurchToolsClient(serializedJar?: string): { client: ChurchToolsClient; jar: CookieJar } {
  const jar = deserializeJar(serializedJar);
  const client = new ChurchToolsClient(getConfig().churchToolsUrl);
  client.setRequestTimeout(REQUEST_TIMEOUT_MS);
  client.setCookieJar(wrapper, jar);
  return { client, jar };
}

// --- error helpers ----------------------------------------------------------

interface CtErrorLike {
  status?: number;
  code?: string;
  message?: string;
  response?: { status?: number; data?: { message?: unknown; translatedMessage?: unknown } };
}

export function getStatus(err: unknown): number | undefined {
  const e = err as CtErrorLike | null | undefined;
  return e?.response?.status ?? e?.status;
}

/** The (translated) error message ChurchTools returned, if any. */
export function getCtErrorMessage(err: unknown): string | undefined {
  const data = (err as CtErrorLike | null | undefined)?.response?.data;
  for (const candidate of [data?.translatedMessage, data?.message]) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim().slice(0, 300);
  }
  return undefined;
}

/** Log-safe description. Never serialize the error itself: axios errors contain request bodies and cookies. */
export function describeError(err: unknown): string {
  const e = err as CtErrorLike | null | undefined;
  const parts = [e?.code, getStatus(err) !== undefined ? `status ${getStatus(err)}` : undefined, e?.message].filter(Boolean);
  return parts.length ? parts.join(' - ') : 'unknown error';
}

// --- API helpers --------------------------------------------------------------

export interface CtWhoAmI {
  id?: number;
  firstName?: string;
  lastName?: string;
}

export async function fetchWhoAmI(client: ChurchToolsClient): Promise<CtWhoAmI> {
  return client.get<CtWhoAmI>('/whoami');
}

export type RawEvent = Record<string, unknown>;

interface EventsPage {
  data?: RawEvent[];
  meta?: { count?: number; pagination?: { lastPage?: number } };
}

/** Midnight UTC of the day after `to`, plus the hours that day still lasts in time zones west of UTC. */
const endOfRange = (to: string): number => Date.parse(`${to}T00:00:00Z`) + 36 * 3600_000;

/**
 * The events from `from` to `to`, with their service assignments. Pages through /events manually (the client's
 * getAllPages requires meta.pagination). With `direction`, ChurchTools pages in order of the start but ignores `to`:
 * the paging has to stop there, or it would read all future events.
 */
export async function fetchAllEvents(client: ChurchToolsClient, from: string, to: string): Promise<RawEvent[]> {
  const events: RawEvent[] = [];
  const end = endOfRange(to);
  const inRange = (e: RawEvent) => !(Date.parse(String(e.startDate)) >= end);
  for (let page = 1; page <= EVENTS_MAX_PAGES; page++) {
    const response = await client.get<AxiosResponse<EventsPage>>(
      '/events',
      { from, to, page, limit: EVENTS_PAGE_SIZE, direction: 'forward', include: 'eventServices' },
      { rawResponse: true },
    );
    const body = response.data;
    const items = Array.isArray(body?.data) ? body.data : [];
    events.push(...items);

    const lastPage = body?.meta?.pagination?.lastPage;
    const count = body?.meta?.count;
    if (lastPage !== undefined && lastPage <= page) break;
    if (count !== undefined && events.length >= count) break;
    if (items.length < EVENTS_PAGE_SIZE || !inRange(items[items.length - 1])) break;
  }
  return events.filter(inRange);
}
