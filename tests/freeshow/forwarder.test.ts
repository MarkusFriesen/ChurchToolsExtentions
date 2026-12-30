import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { aim, type Projector } from '@/lib/server/hub/freeshow/projector';
import { cue, next, section, setup } from './fakeProjector';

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
  const target = { showId: 'a', found: [{ slides: [2], letters: [9] }, { slides: [4], letters: [9] }] };
  assert.equal(aim(following, { showId: 'a', index: 2 }, { showId: 'a', found: target.found.slice(0, 1) }, false).select, null);
  assert.equal(aim(following, { showId: 'a', index: 3 }, target, false).select, 4);
  assert.equal(aim({ state: 'opening' }, { showId: 'a', index: 3 }, target, true).select, 2);
});

test('the song is opened in the window of FreeShow once, also if it starts with an intro without slide', async (t) => {
  const { state, take } = setup(t);
  state.without = [0];
  await take(cue(1, { start: true, now: section(0) }));
  assert.deepEqual([state.opened, state.selected], [['a'], []]);
  await take(cue(2, { now: section(1) }));
  await take(cue(3, { now: section(2) }));
  assert.deepEqual(state.opened, ['a']);
  await take(cue(1, { start: true, now: section(1) }, 'b'));
  assert.deepEqual(state.opened, ['a', 'b']);
});

test('a hub that starts in the middle of a song opens nothing', async (t) => {
  const { state, take } = setup(t);
  state.screen = { showId: 'a', index: 0 };
  await take(cue(7, { now: section(1) }));
  assert.deepEqual(state.opened, []);
});

test('a song without sections: its show is opened at the first slide, and nothing is turned after that', async (t) => {
  const { state, take, tick } = setup(t);
  await take(cue(1, { start: true, sections: [], aliveMs: 4000 }));
  assert.deepEqual([state.selected, state.opened], [['a0'], ['a']]);
  state.screen = { showId: 'a', index: 2 }; // turned by hand
  for (const seq of [2, 3, 4]) {
    await tick(4000);
    await take(cue(seq, { aliveMs: 4000 }));
  }
  await take(cue(5, { stop: true }));
  await tick(60_000);
  assert.deepEqual([state.selected, state.opened], [['a0'], ['a']]);
  assert.deepEqual(state.screen, { showId: 'a', index: 2 });
  // the next song goes by its sections again
  await take(cue(1, { start: true, sections: [section(1)], now: section(1) }, 'b'));
  assert.deepEqual(state.selected, ['a0', 'b1']);
});

test('a song without sections leaves the projector to whoever takes it', async (t) => {
  const { state, take, tick } = setup(t);
  await take(cue(1, { start: true, sections: [], aliveMs: 4000 }));
  state.screen = null;
  await tick(4000);
  await take(cue(2, { aliveMs: 4000 }));
  assert.deepEqual([state.selected, state.screen], [['a0'], null]);
});

test('a song without sections: when FreeShow did not answer, its next cue tries again', async (t) => {
  const { state, take } = setup(t);
  state.down = true;
  await take(cue(1, { start: true, sections: [], aliveMs: 4000 }));
  await take(cue(2, { aliveMs: 4000 }));
  assert.deepEqual([state.selected, state.failed], [[], 1]);
  state.down = false;
  await take(cue(3, { aliveMs: 4000 }));
  await take(cue(4, { aliveMs: 4000 }));
  assert.deepEqual([state.selected, state.failed], [['a0'], 1]);
});

test('a song without sections whose start was lost does not take the projector', async (t) => {
  const { state, take } = setup(t);
  await take(cue(1, { start: true, sections: [section(0)], now: section(0) }));
  await take(cue(2, { aliveMs: 4000 }, 'b'));
  assert.deepEqual(state.selected, ['a0']);
});
