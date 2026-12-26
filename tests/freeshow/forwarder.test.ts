import assert from 'node:assert/strict';
import { mock, test, type TestContext } from 'node:test';
import type { StreamedCue } from '@/lib/liveTypes';
import { Forwarder } from '@/lib/server/hub/freeshow/forwarder';
import { aim, type Projector, type Screen, type Target } from '@/lib/server/hub/freeshow/projector';

const section = (index: number) => ({ kind: 'verse', n: index + 1, index }) as const;
const next = (index: number, inMs: number) => ({ ...section(index), inMs });
const cue = (seq: number, more: Partial<StreamedCue> = {}, play = 'a'): StreamedCue =>
  ({ songId: 1, arrangementId: 1, position: 1, play, seq, ...more });

/** Lets everything run that waits for nothing but promises. */
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

/** FreeShow with one show per run: verse n is slide n - 1. */
function setup(t: TestContext) {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const state = {
    screen: { showId: 'other', index: 3 } as Screen,
    without: [] as number[],
    down: false,
    failed: 0,
    selected: [] as string[],
    /** FreeShow answers only after this. */
    gate: Promise.resolve(),
  };
  const forwarder = new Forwarder({
    find: async ({ cue: { play }, section: { n = 0 } }): Promise<Target | null> =>
      (state.without.includes(n - 1) ? null : { showId: play, found: [n - 1] }),
    screen: async () => {
      await state.gate;
      if (state.down) throw new Error('down');
      return state.screen;
    },
    select: async (showId, index) => {
      state.selected.push(`${showId}${index}`);
      state.screen = { showId, index };
    },
    failed: () => { state.failed++; },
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

test('the song takes the projector and goes on by its times', async (t) => {
  const { state, take, tick } = setup(t);
  await take(cue(1, { start: true, next: next(0, 4000) }));
  assert.deepEqual(state.selected, ['a0']);
  await take(cue(2, { now: section(0), next: next(1, 9000) }));
  await tick(7999);
  assert.deepEqual(state.selected, ['a0']);
  await tick(1);
  assert.deepEqual(state.selected, ['a0', 'a1']);
});

test('a newer cue takes the place of a slide that is planned', async (t) => {
  const { state, take, tick } = setup(t);
  await take(cue(1, { start: true, now: section(0), next: next(1, 5000) }));
  await take(cue(2, { now: section(0), next: next(2, 8000) }));
  await tick(5000);
  assert.deepEqual(state.selected, ['a0']);
  await tick(2000);
  assert.deepEqual(state.selected, ['a0', 'a2']);
});

test('while FreeShow is slow only the latest section counts', async (t) => {
  const { state, take, hold } = setup(t);
  await take(cue(1, { start: true, now: section(0) }));
  const answer = hold();
  for (const i of [1, 2, 3]) await take(cue(i + 1, { now: section(i) }));
  await answer();
  assert.deepEqual(state.selected, ['a0', 'a3']);
});

test('a song whose first slide was overtaken by the next one still takes the projector', async (t) => {
  const { state, take, hold } = setup(t);
  const answer = hold();
  await take(cue(1, { start: true, now: section(0) }));
  await take(cue(2, { now: section(1) }));
  await answer();
  assert.deepEqual(state.selected, ['a1']);
});

test('stop: neither the planned slide nor the one FreeShow is asked for', async (t) => {
  for (const stop of [{ stop: true }, { stop: true, lost: true }] as const) {
    const { state, take, tick, hold } = setup(t);
    await take(cue(1, { start: true, now: section(0), next: next(1, 5000) }));
    await take(cue(2, stop));
    await tick(10_000);
    assert.deepEqual(state.selected, ['a0']);
    const answer = hold();
    await take(cue(1, { start: true, now: section(0) }, 'b'));
    await take(cue(2, stop, 'b'));
    await answer();
    assert.deepEqual(state.selected, ['a0']);
    mock.timers.reset();
  }
});

test('after a stop the server made up the run goes on', async (t) => {
  const { state, take, tick } = setup(t);
  await take(cue(1, { start: true, now: section(0), next: next(1, 5000) }));
  await take(cue(2, { stop: true, lost: true }));
  await take(cue(2, { now: section(0), next: next(1, 3000) }));
  await tick(2000);
  assert.deepEqual(state.selected, ['a0', 'a1']);
});

test('whoever puts something else on the projector, or clears it, is left alone until the next song', async (t) => {
  for (const screen of [{ showId: 'announcements', index: 0 }, null]) {
    const { state, take } = setup(t);
    await take(cue(1, { start: true, now: section(0) }));
    state.screen = screen;
    await take(cue(2, { now: section(1) }));
    // also when the song is put back by hand
    state.screen = { showId: 'a', index: 0 };
    await take(cue(3, { now: section(2) }));
    assert.deepEqual(state.selected, ['a0']);
    await take(cue(1, { start: true, now: section(0) }, 'b'));
    assert.deepEqual(state.selected, ['a0', 'b0']);
    mock.timers.reset();
  }
});

test('another slide of the same song by hand is no reason to stop', async (t) => {
  const { state, take } = setup(t);
  await take(cue(1, { start: true, now: section(0) }));
  state.screen = { showId: 'a', index: 7 };
  await take(cue(2, { now: section(1) }));
  assert.deepEqual(state.selected, ['a0', 'a1']);
});

test('a song that starts with an intro without slide takes the projector later, if nobody has touched it', async (t) => {
  for (const touched of [false, true]) {
    const { state, take } = setup(t);
    state.without = [0];
    await take(cue(1, { start: true, now: section(0) }));
    if (touched) state.screen = { showId: 'announcements', index: 0 };
    await take(cue(2, { now: section(1) }));
    assert.deepEqual(state.selected, touched ? [] : ['a1']);
    mock.timers.reset();
  }
});

test('when FreeShow did not answer at the start, the next section takes the projector', async (t) => {
  const { state, take } = setup(t);
  state.down = true;
  await take(cue(1, { start: true, now: section(0) }));
  assert.equal(state.failed, 1);
  state.down = false;
  await take(cue(2, { now: section(1) }));
  assert.deepEqual(state.selected, ['a1']);
});

test('a hub that starts in the middle of a song goes on only if the song is on the projector', async (t) => {
  for (const showId of ['a', 'other']) {
    const { state, take } = setup(t);
    state.screen = { showId, index: 0 };
    await take(cue(7, { now: section(1) }));
    assert.deepEqual(state.selected, showId === 'a' ? ['a1'] : []);
    mock.timers.reset();
  }
});

test('aim: the slide that is there already is not selected again; a repeated one goes on from the screen', () => {
  const following: Projector = { state: 'following' };
  const target = { showId: 'a', found: [2, 4] };
  assert.equal(aim(following, { showId: 'a', index: 2 }, { showId: 'a', found: [2] }, false).select, null);
  assert.equal(aim(following, { showId: 'a', index: 3 }, target, false).select, 4);
  assert.equal(aim({ state: 'opening' }, { showId: 'a', index: 3 }, target, true).select, 2);
});
