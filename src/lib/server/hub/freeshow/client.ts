// Talks to FreeShow, the program with the slides on the projector, on the same computer (HUB_FREESHOW_URL). Its shows
// are kept: a cue asks for the same ones again and again, and must not wait for FreeShow. What is no longer fresh is
// still used, and read again meanwhile for the next time.

import { getFreeShowUrl } from '../../config';
import { isObject } from '../../raw';
import { readLimited } from '../../readLimited';
import { readShowNames, readSlides, type ShowName, type Slide } from './show';

const TIMEOUT_MS = 1000;
const MAX_ANSWER_BYTES = 20 * 1024 * 1024;
/** Older than this it is read again in the background ... */
const NAMES_FRESH_MS = 30_000;
const SLIDES_FRESH_MS = 1500;
/** ... and older than this the answer is waited for: nobody has asked for long. */
const NAMES_WAIT_MS = 5 * 60_000;
const SLIDES_WAIT_MS = 30_000;
/** A title that is not there: the song may just have been imported. */
const NAMES_AGAIN_MS = 10_000;

/** `value` as of `at`; `pending`: it is being read. */
interface Cached<T> { value?: T; at: number; pending?: Promise<T> }

/** FreeShow did not answer, or not as expected; it is in the log. */
export class FreeShowError extends Error {}

interface Store {
  names: Cached<ShowName[]>;
  slides: Map<string, Cached<Slide[]>>;
  /** FreeShow has not answered last time; said once in the log. */
  down: boolean;
}

// on globalThis: routes and pages are separate bundles
const global = globalThis as typeof globalThis & { __hubFreeShow?: Store };
const store: Store = (global.__hubFreeShow ??= { names: { at: 0 }, slides: new Map(), down: false });

async function send(action: string, data: object): Promise<unknown> {
  const url = getFreeShowUrl();
  if (!url) throw new Error('HUB_FREESHOW_URL is not set');
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...data, action }),
    cache: 'no-store',
    // nowhere but to this computer
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`status ${response.status}`);
  const bytes = await readLimited(response, MAX_ANSWER_BYTES);
  if (!bytes) throw new Error('the answer is too large');
  if (!bytes.length) return null; // an action, or a show that does not exist
  const answer: unknown = JSON.parse(new TextDecoder().decode(bytes));
  return isObject(answer) ? answer.data : null;
}

/** Runs an action of FreeShow's API and returns its data. Throws if there is no answer within a second. */
async function call(action: string, data: object = {}): Promise<unknown> {
  try {
    const answer = await send(action, data);
    if (store.down) console.log('[hub] FreeShow answers again.');
    store.down = false;
    return answer;
  } catch (err) {
    const { message, cause } = err as Error;
    const reason = (cause as NodeJS.ErrnoException | undefined)?.code ?? message;
    if (!store.down) console.error(`[hub] FreeShow does not answer (${action}): ${reason}`);
    store.down = true;
    throw new FreeShowError(reason);
  }
}

/**
 * The kept value. One older than `freshMs` is read again meanwhile, one older than `waitMs` before; several callers
 * wait for the same answer. If FreeShow does not answer, the kept one stays; throws only if there is none. A value that
 * has not changed stays the same object, for what is kept about it (matchCache.ts).
 */
async function cached<T>(entry: Cached<T>, freshMs: number, waitMs: number, load: () => Promise<T>): Promise<T> {
  const { value } = entry;
  const age = performance.now() - entry.at;
  if (value !== undefined && age < freshMs) return value;
  entry.pending ??= load()
    .then((loaded) => {
      if (JSON.stringify(loaded) !== JSON.stringify(entry.value)) entry.value = loaded;
      entry.at = performance.now();
      return entry.value ?? loaded;
    })
    .finally(() => { entry.pending = undefined; });
  if (value === undefined) return entry.pending;
  const answer = entry.pending.catch(() => value);
  return age < waitMs ? value : answer;
}

/** The names of all shows. `again`: something was not among them. */
export const showNames = (again = false): Promise<ShowName[]> =>
  cached(store.names, again ? NAMES_AGAIN_MS : NAMES_FRESH_MS, again ? 0 : NAMES_WAIT_MS, async () => {
    const names = readShowNames(await call('get_shows'));
    const ids = new Set(names.map((n) => n.id));
    for (const id of store.slides.keys()) if (!ids.has(id)) store.slides.delete(id);
    return names;
  });

/** The slides of a show; ones older than `freshMs` are read again. None if it does not exist any more. */
export function showSlides(id: string, freshMs = SLIDES_FRESH_MS): Promise<Slide[]> {
  const entry = store.slides.get(id) ?? { at: 0 };
  store.slides.set(id, entry);
  return cached(entry, freshMs, SLIDES_WAIT_MS, async () => readSlides(await call('get_show', { id })));
}

/** The slide on the screen, `index` counted from 0; null if there is none. */
export async function slideOnScreen(): Promise<{ showId: string; index: number } | null> {
  const output = await call('get_output');
  const slide = isObject(output) ? output.slide : null;
  if (!isObject(slide) || typeof slide.id !== 'string' || typeof slide.index !== 'number') return null;
  return { showId: slide.id, index: slide.index };
}

/** Puts a slide on the screen. FreeShow counts from 0 in its answers, but from 1 here. */
export async function selectSlide(showId: string, index: number): Promise<void> {
  await call('index_select_slide', { showId, index: index + 1 });
}
