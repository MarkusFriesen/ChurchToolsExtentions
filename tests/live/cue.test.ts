import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCue, readStreamedCue, type LiveCue, type PlannedSection } from '@/lib/pageCue';
import { rememberCue, replayCue } from '@/lib/server/lastCue';

const section = (index: number, inMs: number): PlannedSection => ({ kind: 'verse', n: index + 1, index, inMs });
const played = (index: number) => ({ kind: 'verse', n: index + 1, index }) as const;
const cue = (seq: number, more: object = {}): LiveCue =>
  ({ songId: 1, arrangementId: 1, position: 1, play: 'a', seq, ...more });
const body = (more: object) => ({ ...cue(1, more) }) as Record<string, unknown>;
const checkCue = (raw: object): LiveCue => {
  const read = readCue(raw);
  assert.ok(read);
  return read;
};
const refused = (more: object) => assert.equal(readCue(body(more)), null);

test('a plan is taken over field by field', () => {
  const ahead = [{ ...section(1, 2000), extra: 1 }, section(2, 3000)];
  const parsed = checkCue({ ...body({ next: section(0, 1000), ahead }), replay: true, sentAt: 5 });
  assert.deepEqual(parsed, cue(1, { next: section(0, 1000), ahead: [section(1, 2000), section(2, 3000)] }));
});

test('a plan needs a next section, rising times and at most 64 entries; a wrong one costs only the plan', () => {
  const plan = (n: number) => Array.from({ length: n }, (_, i) => section(i + 1, 1001 + i));
  assert.equal(checkCue(body({ next: section(0, 1000), ahead: plan(64) })).ahead?.length, 64);
  const dropped = ({ ahead, ...more }: { ahead: unknown; next?: PlannedSection }) =>
    assert.deepEqual(checkCue(body({ now: played(4), ...more, ahead })), cue(1, { now: played(4), ...more }));
  dropped({ next: section(0, 1000), ahead: plan(65) });
  dropped({ ahead: [section(1, 2000)] });
  dropped({ next: section(0, 1000), ahead: [section(1, 1000)] });
  dropped({ next: section(0, 1000), ahead: [section(1, 3000), section(2, 3000)] });
  dropped({ next: section(0, 1000), ahead: [section(1, 2000.5)] });
  dropped({ next: section(0, 1000), ahead: [played(1)] });
  dropped({ next: section(0, 1000), ahead: { length: 1 } });
  dropped({ next: section(0, 1000), ahead: [null] });
});

test('anything else that is wrong costs the cue', () => {
  refused({ next: section(0, -1) });
  refused({ now: { kind: 'verse', index: -1 } });
  refused({ now: { index: 1 } });
  refused({ position: 0 });
});

test('sections of a kind only a newer ClickTrack knows are left out, the rest counts', () => {
  const solo = (index: number, inMs?: number) => ({ kind: 'solo', index, inMs });
  const sections = [{ kind: 'verse' }, { kind: 'solo' }];
  assert.deepEqual(checkCue(body({ start: true, sections, now: solo(0) })), cue(1, { start: true, sections: [{ kind: 'verse' }] }));
  assert.deepEqual(
    checkCue(body({ next: section(0, 1000), ahead: [solo(1, 2000), section(2, 3000)] })),
    cue(1, { next: section(0, 1000), ahead: [section(2, 3000)] }),
  );
  assert.deepEqual(
    checkCue(body({ next: solo(0, 1000), ahead: [section(1, 2000), section(2, 3000)] })),
    cue(1, { next: section(1, 2000), ahead: [section(2, 3000)] }),
  );
  assert.deepEqual(checkCue(body({ next: solo(0, 1000) })), cue(1));
});

test('a device reads what the server adds; a request cannot say it', () => {
  const stop = { ...body({ stop: true }), lost: true, replay: true, sentAt: 5 };
  assert.deepEqual(readStreamedCue(stop), stop);
  assert.deepEqual(checkCue(stop), cue(1, { stop: true }));
  assert.equal(readStreamedCue({ ...stop, sentAt: 'x' }), null);
});

test('aliveMs: whole milliseconds from 1 s to 60 s; a request cannot say that the click is lost', () => {
  assert.equal(checkCue(body({ aliveMs: 1000 })).aliveMs, 1000);
  assert.equal(checkCue(body({ aliveMs: 60_000 })).aliveMs, 60_000);
  assert.ok(!('aliveMs' in checkCue(body({}))));
  for (const aliveMs of [999, 60_001, 1500.5, '2000', null]) refused({ aliveMs });
  assert.deepEqual(checkCue(body({ stop: true, lost: true })), cue(1, { stop: true }));
});

test('an empty plan is dropped, and any plan of a stop is ignored', () => {
  assert.ok(!('ahead' in checkCue(body({ next: section(0, 1000), ahead: [] }))));
  assert.deepEqual(checkCue(body({ stop: true, ahead: 'x' })), cue(1, { stop: true }));
});

test('100 sections are taken, more than 200 are not', () => {
  const sections = Array.from({ length: 100 }, () => ({ kind: 'chorus' }));
  assert.equal(checkCue(body({ start: true, sections })).sections?.length, 100);
  refused({ start: true, sections: Array.from({ length: 201 }, () => ({ kind: 'chorus' })) });
});

const planned = cue(2, { now: played(0), next: section(1, 1000), ahead: [section(2, 3000), section(3, 5000)] });
const start = cue(1, { start: true, sections: [{ kind: 'verse', n: 1 }], next: section(0, 100) });

test('the replay brings the whole plan up to date', () => {
  const last = rememberCue(rememberCue(null, start, 0), planned, 10_000);
  const head = { ...cue(2), start: true, sections: start.sections, replay: true };
  assert.deepEqual(replayCue(last, 10_400), {
    ...head, sentAt: 10_400, now: played(0), next: section(1, 600), ahead: [section(2, 2600), section(3, 4600)],
  });
  assert.deepEqual(replayCue(last, 11_000), {
    ...head, sentAt: 11_000, now: played(1), next: section(2, 2000), ahead: [section(3, 4000)],
  });
  // two sections have started meanwhile
  assert.deepEqual(replayCue(last, 13_500), { ...head, sentAt: 13_500, now: played(2), next: section(3, 1500) });
});

test('a plan that has run out stays at its last section until the cue is too old', () => {
  const last = rememberCue(null, planned, 0);
  for (const at of [5000, 60_000, 599_999]) {
    const replay = replayCue(last, at);
    assert.deepEqual([replay?.now, replay?.next, replay?.ahead], [played(3), undefined, undefined]);
  }
  assert.equal(replayCue(last, 600_000), null);
});

test('a cue is repeated as long as its plan goes, however old it is', () => {
  const long = cue(2, { now: played(0), next: section(1, 300_000), ahead: [section(2, 700_000)] });
  const last = rememberCue(null, long, 0);
  assert.deepEqual([replayCue(last, 650_000)?.now, replayCue(last, 650_000)?.next], [played(1), section(2, 50_000)]);
  assert.equal(replayCue(last, 700_000), null);
});

test('a run that was replaced or has stopped is over: its late cues change nothing', () => {
  const run = (play: string, seq: number, more: object = {}) => ({ ...cue(seq, more), play });
  let last = rememberCue(null, run('a', 1, { start: true }), 0);
  last = rememberCue(last, run('b', 1, { start: true, now: played(0) }), 0);
  assert.equal(rememberCue(last, run('a', 7, { now: played(5) }), 1), last);
  assert.equal(rememberCue(last, run('a', 8, { stop: true }), 1), last);
  assert.equal(replayCue(last, 2)?.play, 'b');
  // the end of a run nobody has heard of; what still comes from it does not count either
  last = rememberCue(last, run('c', 5, { stop: true }), 3);
  assert.equal(last.cue.play, 'b');
  assert.equal(rememberCue(last, run('c', 4, { now: played(1) }), 4), last);
  last = rememberCue(last, run('b', 2, { stop: true }), 5);
  assert.equal(rememberCue(last, run('b', 3, { now: played(1) }), 6), last);
  assert.equal(replayCue(last, 7)?.stop, true);
});

test('a run that was replaced goes on once the other one has stopped, not before', () => {
  const run = (play: string, seq: number, more: object = {}) => ({ ...cue(seq, more), play });
  let last = rememberCue(rememberCue(null, run('a', 1), 0), run('b', 1), 0);
  assert.equal(rememberCue(last, run('a', 2), 1), last);
  last = rememberCue(last, run('b', 2, { stop: true }), 2);
  assert.equal(rememberCue(last, run('a', 3, { now: played(1) }), 3).cue.play, 'a');
});

test('without a section to come the one that sounds stays; the count-in has none', () => {
  assert.deepEqual(replayCue(rememberCue(null, cue(1, { now: played(4) }), 0), 9000)?.now, played(4));
  const countIn = replayCue(rememberCue(null, start, 0), 50);
  assert.ok(countIn && !('now' in countIn) && countIn.next?.inMs === 50);
});

test('a stop is repeated, too; late cues do not undo it', () => {
  const stopped = rememberCue(rememberCue(null, planned, 0), cue(3, { stop: true }), 100);
  assert.deepEqual(replayCue(stopped, 900_000), { ...cue(3), stop: true, replay: true, sentAt: 900_000 });
  assert.equal(rememberCue(stopped, planned, 200), stopped);
  // the end of another run than the last one
  const other = { ...cue(9, { stop: true }), play: 'b' };
  assert.equal(replayCue(rememberCue(rememberCue(null, planned, 0), other, 100), 100)?.play, 'a');
  // the next run
  assert.equal(rememberCue(stopped, { ...start, play: 'b' }, 300).cue.play, 'b');
});
