import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LiveCue } from '@/lib/liveTypes';
import { nextStep, NO_RUN, type Run, type Step } from '@/lib/server/hub/freeshow/schedule';

const verse = { kind: 'verse', n: 1, index: 0 } as const;
const chorus = { kind: 'chorus', index: 1 } as const;
const cue = (seq: number, more: Partial<LiveCue> = {}, play = 'a'): LiveCue =>
  ({ songId: 1, arrangementId: 1, position: 1, play, seq, ...more });

function step(run: Run, c: LiveCue): Step {
  const result = nextStep(run, c, 1000);
  assert.ok(result);
  return result;
}

test('count-in: the first section is shown at once and only once', () => {
  const first = step(NO_RUN, cue(1, { start: true, next: { ...verse, inMs: 4000 } }));
  assert.equal(first.show?.section.kind, 'verse');
  assert.equal(first.show?.opens, true);
  assert.equal(first.later, undefined);
  const second = step(first.run, cue(2, { now: verse, next: { ...chorus, inMs: 8000 } }));
  assert.equal(second.show, undefined);
  assert.deepEqual([second.later?.section.kind, second.later?.inMs, second.later?.opens], ['chorus', 7000, false]);
});

test('a newer cue plans again; a section that is shown is not shown again', () => {
  const first = step(NO_RUN, cue(1, { start: true, now: verse, next: { ...chorus, inMs: 5000 } }));
  assert.equal(first.show?.section.kind, 'verse');
  assert.equal(step(first.run, cue(2, { now: verse, next: { ...chorus, inMs: 500 } })).later?.inMs, 0);
  const shown = { ...first.run, shown: 1 };
  assert.equal(step(shown, cue(2, { now: verse, next: { ...chorus, inMs: 500 } })).later, undefined);
  assert.equal(step(shown, cue(2, { now: chorus })).show, undefined);
  // the cue that announced the chorus did not get here
  assert.equal(step(first.run, cue(2, { now: chorus })).show?.section.kind, 'chorus');
});

test('late cues and cues of runs that are over are dropped', () => {
  const a = step(NO_RUN, cue(5, { now: verse })).run;
  assert.equal(nextStep(a, cue(5, { now: chorus }), 1000), null);
  const b = step(a, cue(1, { start: true, now: verse }, 'b')).run;
  assert.equal(nextStep(b, cue(6, { now: chorus }), 1000), null);
  assert.equal(nextStep(b, cue(7, { stop: true }), 1000), null);
});

test('stop ends the run that leads, no other', () => {
  const a = step(NO_RUN, cue(1, { now: verse, next: { ...chorus, inMs: 5000 } })).run;
  assert.equal(step(a, cue(2, { stop: true })).stop, true);
  const other = step(a, cue(9, { stop: true }, 'c'));
  assert.equal(other.keep, true);
  assert.equal(other.stop, undefined);
  assert.equal(nextStep(other.run, cue(8, { now: verse }, 'c'), 1000), null);
});
