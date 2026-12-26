import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forgetPlan, nextStep, NO_CLICK, takeCue, TURN_BEFORE_MS, type ClickRun } from '@/lib/client/clickPlan';
import type { PlannedSection, StreamedCue } from '@/lib/liveTypes';
import { ServerClock } from '@/lib/client/liveSync/serverClock';
import { rememberCue, replayCue } from '@/lib/server/lastCue';

const section = (index: number, inMs: number): PlannedSection => ({ kind: 'verse', index, inMs });
const played = (index: number) => ({ kind: 'verse', index }) as const;
const cue = (seq: number, more: Partial<StreamedCue> = {}): StreamedCue =>
  ({ songId: 1, arrangementId: 1, position: 1, play: 'a', seq, ...more });

/** Verses 0 to 3, ten seconds each; the first one starts at 10 s. */
const start = cue(1, {
  start: true, sections: [], next: section(0, 10_000), ahead: [1, 2, 3].map((i) => section(i, 10_000 * (i + 1))),
});

function take(run: ClickRun, c: StreamedCue, at: number, sentAt = at): ClickRun {
  const taken = takeCue(run, c, sentAt, at);
  assert.ok(taken);
  return taken;
}

/** Follows the plan by its own timers from `from` to `to`: [time, section] of every page turn. */
function play(run: ClickRun, from: number, to: number) {
  const turns: [number, number][] = [];
  let at = from;
  for (let i = 0; i < 100; i++) {
    const step = nextStep(run, at);
    run = step.run;
    if (step.show) turns.push([at, step.show.index]);
    if (step.wakeAt === null || step.wakeAt > to) return { run, turns };
    at = step.wakeAt;
  }
  throw new Error('no end');
}

test('one cue turns all pages of the song, each before its section starts', () => {
  const { turns } = play(take(NO_CLICK, start, 0), 0, 100_000);
  assert.deepEqual(turns, [10_000, 20_000, 30_000, 40_000].map((at, i) => [at - TURN_BEFORE_MS, i]));
});

test('a section shorter than the lead: the next one comes when it starts', () => {
  const run = take(NO_CLICK, cue(1, { now: played(0), next: section(1, 5000), ahead: [section(2, 6000)] }), 0);
  assert.deepEqual(play(run, 0, 9000).turns, [[0, 0], [5000 - TURN_BEFORE_MS, 1], [5000, 2]]);
});

test('a newer cue takes the place of the whole plan', () => {
  const { run } = play(take(NO_CLICK, start, 0), 0, 12_000);
  // back to verse 0 in 5 s instead, and nothing known after it
  const jumped = take(run, cue(2, { now: played(0), next: section(3, 5000) }), 12_000);
  assert.deepEqual(play(jumped, 12_000, 99_000).turns, [[17_000 - TURN_BEFORE_MS, 3]]);
  // hold: nothing follows
  assert.deepEqual(play(take(run, cue(2, { now: played(0) }), 12_000), 12_000, 99_000).turns, []);
});

test('a cue at the start of a section moves nothing again, whichever clock is ahead', () => {
  for (const at of [19_900, 20_000, 20_100]) {
    const { run } = play(take(NO_CLICK, start, 0), 0, at);
    const started = take(run, cue(2, { now: played(1), next: section(2, 10_000), ahead: [section(3, 20_000)] }), at);
    assert.deepEqual(play(started, at, at + 5000).turns, [], String(at));
  }
  // this device is at section 1 already, the click says it comes in 200 ms
  const { run } = play(take(NO_CLICK, start, 0), 0, 20_000);
  const early = take(run, cue(2, { now: played(0), next: section(1, 200), ahead: [section(2, 10_200)] }), 20_000);
  assert.deepEqual(play(early, 20_000, 25_000).turns, []);
});

test('a cue that was stuck on its way counts from when it was sent', () => {
  const { run } = play(take(NO_CLICK, start, 0), 0, 24_000);
  const late = cue(2, { now: played(1), next: section(2, 10_000), ahead: [section(3, 20_000)] });
  assert.deepEqual(play(take(run, late, 24_000, 20_000), 24_000, 99_000).turns,
    [[30_000 - TURN_BEFORE_MS, 2], [40_000 - TURN_BEFORE_MS, 3]]);
});

test('a replay that says nothing new changes nothing', () => {
  const { run } = play(take(NO_CLICK, start, 0), 0, 25_000);
  const replay = replayCue(rememberCue(null, start, 0), 25_000);
  assert.ok(replay);
  const again = take(run, replay, 25_000);
  assert.deepEqual([again.now, again.turns, again.nowDone], [run.now, run.turns, run.nowDone]);
  assert.deepEqual(play(again, 25_000, 99_000).turns, [[30_000 - TURN_BEFORE_MS, 2], [40_000 - TURN_BEFORE_MS, 3]]);
});

test('a replay corrects a device that has followed an old plan', () => {
  const { run } = play(take(NO_CLICK, start, 0), 0, 35_000);
  assert.equal(run.now?.index, 2);
  // the band repeated section 0 in between
  const back = take(run, cue(4, { replay: true, start: true, now: played(0), next: section(1, 4000) }), 35_000);
  assert.deepEqual(play(back, 35_000, 99_000).turns, [[35_000, 0], [39_000 - TURN_BEFORE_MS, 1]]);
  // back by one: the section it was in is shown again when it really starts
  const held = take(run, cue(4, { replay: true, start: true, now: played(1), next: section(2, 8000) }), 35_000);
  assert.deepEqual(play(held, 35_000, 99_000).turns, [[35_000, 1], [43_000 - TURN_BEFORE_MS, 2]]);
});

test('late cues are dropped, also as a replay; a cue with a known number counts only as a replay', () => {
  const run = take(NO_CLICK, cue(5, { now: played(1) }), 0);
  assert.equal(takeCue(run, cue(4, { now: played(0) }), 0, 0), null);
  assert.equal(takeCue(run, cue(5, { now: played(0) }), 0, 0), null);
  assert.equal(takeCue(run, cue(4, { now: played(0), replay: true }), 0, 0), null);
  assert.ok(takeCue(run, cue(5, { now: played(1), replay: true }), 0, 0));
});

test('a new run drops the plan and everything late from the run before', () => {
  const { run } = play(take(NO_CLICK, start, 0), 0, 12_000);
  const other = take(run, cue(1, { play: 'b', start: true, next: section(7, 4000) }), 12_000);
  assert.deepEqual(play(other, 12_000, 99_000).turns, [[16_000 - TURN_BEFORE_MS, 7]]);
  assert.equal(takeCue(other, cue(9, { now: played(1) }), 12_000, 12_000), null);
  assert.equal(takeCue(other, cue(9, { now: played(1), replay: true }), 12_000, 12_000), null);
});

test('stop ends the plan', () => {
  const run = take(NO_CLICK, start, 0);
  const stopped = take(run, cue(2, { stop: true }), 5000);
  assert.equal(stopped.song, null);
  assert.deepEqual(play(stopped, 5000, 99_000).turns, []);
  assert.equal(takeCue(stopped, start, 5000, 5000), null);
  // live, the end of an unknown run is not the end of this one; from the server's memory it is
  const other = cue(9, { play: 'b', stop: true });
  assert.equal(play(take(run, other, 5000), 5000, 99_000).turns.length, 4);
  assert.deepEqual(play(take(run, { ...other, replay: true }, 5000), 5000, 99_000).turns, []);
});

test('a stop the server made up ends the plan, but the run may go on', () => {
  const run = take(NO_CLICK, start, 0);
  const lost = take(run, cue(2, { stop: true, lost: true }), 5000);
  assert.equal(lost.song, null);
  assert.equal(takeCue(lost, start, 5000, 5000), null);
  // the click does not know of the server's stop: its next cue has the same number
  for (const seq of [2, 3]) {
    const again = take(lost, cue(seq, { now: played(0), next: section(1, 5000) }), 6000);
    assert.deepEqual(play(again, 6000, 99_000).turns, [[6000, 0], [11_000 - TURN_BEFORE_MS, 1]]);
  }
  // also after switching sync off and on
  assert.ok(takeCue(forgetPlan(lost), cue(2, { now: played(0) }), 6000, 6000));
  // a device that was offline gets it as a replay; that of another run than its own ends nothing
  assert.equal(take(run, cue(2, { stop: true, lost: true, replay: true }), 5000).song, null);
  assert.equal(takeCue(run, cue(9, { play: 'b', stop: true, lost: true }), 5000, 5000), null);
  // a real stop is final
  assert.equal(takeCue(take(run, cue(2, { stop: true }), 5000), cue(3, { now: played(0) }), 6000, 6000), null);
});

test('a cue that was late is put right by the next message', () => {
  const clock = new ServerClock();
  // the device is 500 s ahead; the cue takes 3 s, longer than any before
  clock.heard(0, 503_000);
  const run = take(NO_CLICK, start, clock.at(503_000), 0);
  assert.equal(nextStep(run, clock.at(503_000)).wakeAt, 10_000 - TURN_BEFORE_MS);
  assert.ok(clock.heard(4000, 504_050));
  // on the device's clock: 10 s after it was sent, not 13 s
  const turnAt = 500_050 + 10_000 - TURN_BEFORE_MS;
  assert.equal(nextStep(run, clock.at(turnAt - 1)).show, null);
  assert.equal(nextStep(run, clock.at(turnAt)).show?.index, 0);
});

test('after a restart of the server the sections that were shown stay so, though its clock is another one', () => {
  const { run } = play(take(NO_CLICK, start, 500_000), 500_000, 515_000);
  const going = cue(2, { now: played(0), next: section(1, 5000), ahead: [section(2, 15_000)] });
  const after = takeCue(run, going, 2000, 2000, 515_000);
  assert.ok(after);
  assert.deepEqual(play(after, 2000, 13_000).turns, [[7000 - TURN_BEFORE_MS, 1]]);
});

test('after a sleep only the section that sounds is shown, once', () => {
  const { run } = play(take(NO_CLICK, start, 0), 0, 1000);
  const { run: awake, show, wakeAt } = nextStep(run, 34_000);
  assert.deepEqual([show?.index, wakeAt], [2, 40_000 - TURN_BEFORE_MS]);
  assert.equal(nextStep(awake, 34_001).show, null);
});

test('a click whose plan has run out is over after ten minutes without a cue', () => {
  const { run } = play(take(NO_CLICK, start, 0), 0, 599_999);
  assert.ok(run.song);
  assert.equal(nextStep(run, 600_000).run.song, null);
});

test('sync off and on again: the replay shows the section that sounds', () => {
  const { run } = play(take(NO_CLICK, start, 0), 0, 25_000);
  const off = forgetPlan(run);
  assert.deepEqual(play(off, 25_000, 99_000).turns, []);
  const again = take(off, cue(1, { start: true, replay: true, now: played(1) }), 26_000);
  assert.deepEqual(play(again, 26_000, 99_000).turns, [[26_000, 1]]);
});
