import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type { StreamedCue } from '@/lib/pageCue';
import { CueMemory } from '@/lib/server/cueMemory';

const played = { kind: 'verse', index: 0 } as const;
const cue = (seq: number, more: Partial<StreamedCue> = {}): StreamedCue =>
  ({ songId: 1, arrangementId: 1, position: 1, play: 'a', seq, ...more });

function room() {
  const sent: StreamedCue[] = [];
  const lost: StreamedCue[] = [];
  const memory = new CueMemory(({ sentAt, ...c }) => { assert.ok(sentAt !== undefined); sent.push(c); });
  return { sent, lost, memory, take: (c: StreamedCue) => memory.take(c, (stop) => lost.push(stop)) };
}

test('a sender that has promised cues and falls silent stops the run', (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const { sent, lost, memory, take } = room();
  take(cue(1, { start: true, aliveMs: 1000 }));
  mock.timers.tick(2900);
  take(cue(2, { now: played, aliveMs: 1000 }));
  mock.timers.tick(2900);
  take(cue(1, { aliveMs: 1000 })); // late, but somebody is there
  mock.timers.tick(2999);
  assert.deepEqual([sent.length, lost.length], [2, 0]);
  mock.timers.tick(1);
  const stop = cue(3, { stop: true, lost: true });
  assert.deepEqual([sent.at(-1), lost], [stop, [stop]]);
  const { sentAt, ...replay } = memory.replay()!;
  assert.ok(sentAt !== undefined);
  assert.deepEqual(replay, { ...stop, replay: true });
  mock.timers.tick(100_000);
  assert.equal(sent.length, 3);
});

test('a run that was given up goes on with its next cue, and can be given up again', (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  for (const seq of [2, 3]) {
    const { sent, lost, memory, take } = room();
    take(cue(1, { start: true, sections: [{ kind: 'verse' }], aliveMs: 1000 }));
    mock.timers.tick(3000);
    assert.equal(lost.length, 1);
    take(cue(seq, { now: played, aliveMs: 1000 }));
    assert.equal(sent.at(-1)?.seq, seq);
    const replay = memory.replay();
    assert.deepEqual([replay?.stop, replay?.now, replay?.sections], [undefined, played, [{ kind: 'verse' }]]);
    mock.timers.tick(3000);
    assert.equal(lost[1].seq, seq + 1);
  }
});

test('without a promise, or after a stop, nothing is made up', (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const { sent, lost, memory, take } = room();
  take(cue(1, { start: true, now: played }));
  mock.timers.tick(500_000);
  assert.equal(memory.replay()?.now, played);
  take(cue(2, { now: played, aliveMs: 1000 }));
  take(cue(3, { stop: true, aliveMs: 1000 }));
  mock.timers.tick(500_000);
  assert.deepEqual([sent.length, lost.length], [3, 0]);
});

test('of a late first cue the sections still reach the devices, once', () => {
  const { sent, take } = room();
  const start = cue(1, { start: true, sections: [{ kind: 'verse' }] });
  take(cue(2, { now: played }));
  take(start);
  take(start);
  assert.deepEqual(sent, [cue(2, { now: played }), { ...cue(2, { ...start, seq: 2, now: played }), replay: true }]);
});

test('late cues of a run that was replaced do not reach the devices, nor keep the new run alive', (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  const { sent, lost, take } = room();
  take(cue(1, { start: true }));
  take(cue(1, { play: 'b', start: true, aliveMs: 1000 }));
  mock.timers.tick(2000);
  take(cue(2, { now: played }));
  assert.equal(sent.length, 2);
  mock.timers.tick(1000);
  assert.equal(lost[0].play, 'b');
});
