// Talks to FreeShow, the program with the slides on the projector, on the same computer (HUB_FREESHOW_URL). Its shows
// are kept for a moment: a cue asks for the same ones again and again.

import { getFreeShowUrl } from '../../config';
import { isObject } from '../../raw';
import { readLimited } from '../../readLimited';
import { readShowNames, readSlides, type ShowName, type Slide } from './show';

const TIMEOUT_MS = 1000;
const MAX_ANSWER_BYTES = 20 * 1024 * 1024;
/** Shows change while the service is prepared, hardly while it runs. */
const NAMES_FOR_MS = 60_000;
const SLIDES_FOR_MS = 30_000;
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

/** The kept value if it is younger than `maxAge`, else a new one; several callers wait for the same answer. */
async function fresh<T>(entry: Cached<T>, maxAge: number, load: () => Promise<T>): Promise<T> {
  if (entry.value !== undefined && performance.now() - entry.at < maxAge) return entry.value;
  entry.pending ??= load()
    .then((value) => {
      entry.value = value;
      entry.at = performance.now();
      return value;
    })
    .finally(() => { entry.pending = undefined; });
  return entry.pending;
}

/** The names of all shows. `again`: something was not among them. */
export const showNames = (again = false): Promise<ShowName[]> =>
  fresh(store.names, again ? NAMES_AGAIN_MS : NAMES_FOR_MS, async () => {
    const names = readShowNames(await call('get_shows'));
    const ids = new Set(names.map((n) => n.id));
    for (const id of store.slides.keys()) if (!ids.has(id)) store.slides.delete(id);
    return names;
  });

/** The slides of a show; none if it does not exist any more. */
export function showSlides(id: string): Promise<Slide[]> {
  const entry = store.slides.get(id) ?? { at: 0 };
  store.slides.set(id, entry);
  return fresh(entry, SLIDES_FOR_MS, async () => readSlides(await call('get_show', { id })));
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
