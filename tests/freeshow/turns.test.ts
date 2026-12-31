import assert from 'node:assert/strict';
import { mock, test, type TestContext } from 'node:test';
import { lengthsOf } from '@/lib/server/hub/freeshow/turns';
import { cue, next, section, setup } from './fakeProjector';

test('lengths: a run that starts in the middle of a section learns later how long it is', () => {
  const lengths = (...cues: Parameters<typeof cue>[]) =>
    cues.reduce((song, args) => lengthsOf(cue(...args), song), lengthsOf(cue(1), [])).map(({ ms }) => ms);
  const joined = { start: true as const, now: section(0), next: next(1, 7000), ahead: [next(2, 11_000)] };
  assert.deepEqual(lengths([1, joined]), [7000, 4000, undefined]);
  const again = { now: section(1), next: next(0, 4000), ahead: [next(1, 19_000)] };
  assert.deepEqual(lengths([1, joined], [2, again]), [15_000, 4000, undefined]);
  // the first plan with all of it counts
  const shorter = { now: section(1), next: next(0, 4000), ahead: [next(1, 24_000)] };
  assert.deepEqual(lengths([1, joined], [2, again], [3, shorter]), [15_000, 4000, undefined]);
});

/** A song with four slides per section, of which the first section has begun and lasts 8 s. */
async function split(t: TestContext) {
  const all = setup(t);
  all.state.count = 4;
  await all.take(cue(1, { start: true, now: section(0), next: next(1, 8000), ahead: [next(2, 16_000)] }));
  assert.deepEqual(all.state.selected, ['a0']);
  return all;
}

test('slides with as many letters share the time of the section, each with the lead', async (t) => {
  const { state, tick } = await split(t);
  await tick(999);
  assert.deepEqual(state.selected, ['a0']);
  await tick(1);
  assert.deepEqual(state.selected, ['a0', 'a1']);
  await tick(2000);
  await tick(2000);
  assert.deepEqual(state.selected, ['a0', 'a1', 'a2', 'a3']);
  // the next section, whose length is in the plan, though no cue comes any more
  await tick(2000);
  await tick(2000);
  assert.deepEqual(state.selected.slice(4), ['a4', 'a5']);
});

test('cues that say nothing new change nothing', async (t) => {
  const { state, take, tick } = await split(t);
  for (let i = 1; i <= 7; i++) {
    await tick(1000);
    await take(cue(i + 1, { now: section(0), next: next(1, 8000 - i * 1000) }));
  }
  assert.deepEqual(state.selected, ['a0', 'a1', 'a2', 'a3', 'a4']);
});

test('after the count-in the time of the first section counts from its first click', async (t) => {
  const { state, take, tick } = setup(t);
  state.count = 2;
  await take(cue(1, { start: true, next: next(0, 4000), ahead: [next(1, 12_000)] }));
  await tick(4000);
  await take(cue(2, { now: section(0), next: next(1, 8000) }));
  await tick(2999);
  assert.deepEqual(state.selected, ['a0']);
  await tick(1);
  assert.deepEqual(state.selected, ['a0', 'a1']);
});

test('without a known length only the first slide: the last section, and a hub that starts in the middle', async (t) => {
  const last = setup(t);
  last.state.count = 4;
  await last.take(cue(1, { start: true, now: section(0) }));
  await last.tick(60_000);
  assert.deepEqual(last.state.selected, ['a0']);
  mock.timers.reset();
  const middle = setup(t);
  middle.state.count = 4;
  middle.state.screen = { showId: 'a', index: 9 };
  await middle.take(cue(7, { now: section(0), next: next(1, 8000) }));
  await middle.tick(6999);
  assert.deepEqual(middle.state.selected, ['a0']);
});

test('stop: the slide stays; if the server made it up, the slides go on with the click', async (t) => {
  const { state, take, tick } = await split(t);
  await take(cue(2, { stop: true, lost: true }));
  await tick(3000);
  assert.deepEqual(state.selected, ['a0']);
  await take(cue(3, { now: section(0), next: next(1, 5000) }));
  await tick(0);
  assert.deepEqual(state.selected, ['a0', 'a2']);
  await take(cue(4, { stop: true }));
  await tick(60_000);
  assert.deepEqual(state.selected, ['a0', 'a2']);
});

test('a jump takes the slides of the old section off', async (t) => {
  const { state, take, tick } = await split(t);
  await take(cue(2, { now: section(2), next: next(3, 12_000) }));
  await tick(1999);
  assert.deepEqual(state.selected, ['a0', 'a8']);
  await tick(1);
  assert.deepEqual(state.selected, ['a0', 'a8', 'a9']);
});

test('another tempo moves the slides that are still to come, and never back', async (t) => {
  const { state, take, tick } = await split(t);
  await tick(1000);
  assert.deepEqual(state.selected, ['a0', 'a1']);
  // 1 s of 16 s: slide 1 would be due only now, slide 2 at 7 s
  await take(cue(2, { now: section(0), next: next(1, 15_000) }));
  await tick(5999);
  assert.deepEqual(state.selected, ['a0', 'a1']);
  await tick(1);
  assert.deepEqual(state.selected, ['a0', 'a1', 'a2']);
});

test('who has turned ahead by hand within the section is not taken back', async (t) => {
  const { state, tick } = await split(t);
  state.screen = { showId: 'a', index: 2 };
  await tick(1000);
  await tick(2000);
  assert.deepEqual(state.selected, ['a0']);
  await tick(2000);
  assert.deepEqual(state.selected, ['a0', 'a3']);
});

test('another section of the song by hand stays until the next section', async (t) => {
  const { state, tick } = await split(t);
  state.screen = { showId: 'a', index: 9 };
  await tick(1000);
  await tick(2000);
  assert.deepEqual(state.selected, ['a0']);
  await tick(4000);
  assert.deepEqual(state.selected, ['a0', 'a4']);
});

test('who takes the projector within a section keeps it until the next song', async (t) => {
  const { state, take, tick } = await split(t);
  state.screen = null;
  await tick(1000);
  state.screen = { showId: 'a', index: 0 };
  await tick(20_000);
  assert.deepEqual(state.selected, ['a0']);
  await take(cue(1, { start: true, now: section(0) }, 'b'));
  assert.deepEqual(state.selected, ['a0', 'b0']);
});

test('a slide that FreeShow did not get is skipped, the next one comes', async (t) => {
  const { state, tick } = await split(t);
  state.down = true;
  await tick(1000);
  state.down = false;
  await tick(2000);
  assert.deepEqual([state.failed, state.selected], [1, ['a0', 'a2']]);
});

test('a section that is played again starts with its first slide again', async (t) => {
  const { state, take, tick } = await split(t);
  await take(cue(2, { now: section(0), next: next(0, 8000), ahead: [next(1, 16_000)] }));
  for (let i = 0; i < 7; i++) await tick(1000);
  assert.deepEqual(state.selected, ['a0', 'a1', 'a2', 'a3', 'a0']);
  await tick(1000);
  await take(cue(3, { now: section(0), next: next(1, 8000) }));
  await tick(1000);
  assert.deepEqual(state.selected.slice(5), ['a1']);
});

test('a slide with more letters stays longer', async (t) => {
  const { state, take, tick } = setup(t);
  state.count = 3;
  state.letters = [50, 0, 25];
  await take(cue(1, { start: true, now: section(0), next: next(1, 20_000) }));
  // half of the time, less the lead; then an empty one, which counts like a line
  await tick(8999);
  assert.deepEqual(state.selected, ['a0']);
  await tick(1);
  assert.deepEqual(state.selected, ['a0', 'a1']);
  await tick(5000);
  assert.deepEqual(state.selected, ['a0', 'a1', 'a2']);
});

test('a repeat that the show has once: back to its first slide, unless somebody has turned ahead', async (t) => {
  for (const ahead of [false, true]) {
    const { state, take, tick } = setup(t);
    state.way = [0, 1, 0, 1, 2];
    state.letters = [10, 10, 10, 10, 10];
    await take(cue(1, { start: true, now: section(0), next: next(1, 10_000) }));
    await tick(1000);
    if (ahead) state.screen = { showId: 'a', index: 2 };
    for (let i = 0; i < 3; i++) await tick(2000);
    assert.deepEqual(state.selected, ahead ? ['a0', 'a1'] : ['a0', 'a1', 'a0', 'a1', 'a2']);
    mock.timers.reset();
  }
});
