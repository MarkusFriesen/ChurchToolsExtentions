// A forwarder with a FreeShow that only notes what it is told, and a clock that the test moves.

import { mock, type TestContext } from 'node:test';
import type { StreamedCue } from '@/lib/pageCue';
import { Forwarder, type Job } from '@/lib/server/hub/freeshow/forwarder';
import type { Screen, Target } from '@/lib/server/hub/freeshow/projector';

export const section = (index: number) => ({ kind: 'verse', n: index + 1, index }) as const;
export const next = (index: number, inMs: number) => ({ ...section(index), inMs });
export const cue = (seq: number, more: Partial<StreamedCue> = {}, play = 'a'): StreamedCue =>
  ({ songId: 1, arrangementId: 1, position: 1, play, seq, ...more });

/** Lets everything run that waits for nothing but promises. */
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

/** FreeShow with one show per run: verse n starts at slide n - 1, or later if the verses have several (`count`). */
export function setup(t: TestContext, find?: (job: Job) => Promise<Target | null>) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  t.after(() => mock.timers.reset());
  const state = {
    screen: { showId: 'other', index: 3 } as Screen,
    without: [] as number[],
    down: false,
    failed: 0,
    selected: [] as string[],
    opened: [] as string[],
    /** Slides of each verse. */
    count: 1,
    /** The way through them, if it is not one after the other. */
    way: null as number[] | null,
    /** Letters of a slide, by its place in the verse. */
    letters: [10, 10, 10, 10],
    /** FreeShow answers only after this. */
    gate: Promise.resolve(),
  };
  const forwarder = new Forwarder({
    find: find ?? (async ({ cue: { play }, section }): Promise<Target | null> => {
      if (!section) return { showId: play, found: [{ slides: [0], letters: [0] }] };
      const { n = 0 } = section;
      return {
        showId: play,
        found: state.without.includes(n - 1)
          ? []
          : [{
            slides: (state.way ?? [...Array(state.count).keys()]).map((slide) => (n - 1) * state.count + slide),
            letters: state.letters.slice(0, state.way?.length ?? state.count),
          }],
      };
    }),
    screen: async () => {
      await state.gate;
      if (state.down) throw new Error('down');
      return state.screen;
    },
    select: async (showId, index) => {
      state.selected.push(`${showId}${index}`);
      state.screen = { showId, index };
    },
    open: async (showId) => { state.opened.push(showId); },
    failed: () => { state.failed++; },
    now: () => Date.now(),
  });
  const take = async (c: StreamedCue) => { forwarder.take(1, c, 1000); await settle(); };
  const tick = async (ms: number) => { mock.timers.tick(ms); await settle(); };
  /** FreeShow answers only when the returned function is called. */
  const hold = () => {
    let open = () => {};
    state.gate = new Promise((resolve) => { open = resolve; });
    return async () => { open(); await settle(); };
  };
  return { state, take, tick, hold };
}
