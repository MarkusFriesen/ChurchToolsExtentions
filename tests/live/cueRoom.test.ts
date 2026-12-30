import assert from 'node:assert/strict';
import { mock, test, type TestContext } from 'node:test';
import type { LiveCue, PlannedSection, StreamedCue } from '@/lib/pageCue';
import { CueRoom } from '@/lib/server/cueRoom';

const section = (index: number, inMs: number): PlannedSection => ({ kind: 'verse', index, inMs });
const cue = (play: string, seq: number, more: Partial<LiveCue> = {}): LiveCue =>
  ({ songId: 1, arrangementId: 1, position: 1, play, seq, ...more });
const start = (play: string, more: Partial<LiveCue> = {}) =>
  cue(play, 1, { start: true, sections: [{ kind: 'verse' }], next: section(0, 9000), ahead: [section(1, 20_000)], ...more });

/** An event: `told` is what its devices get, `slides` what goes to FreeShow (as in the cue route). */
function setup(t: TestContext) {
  let now = 1000;
  mock.timers.enable({ apis: ['setTimeout'] });
  mock.method(performance, 'now', () => now);
  t.after(() => { mock.timers.reset(); mock.restoreAll(); });
  const told: StreamedCue[] = [];
  const slides: StreamedCue[] = [];
  const room = new CueRoom((c) => told.push(c));
  const publish = (c: LiveCue, sender: number) => {
    const counts = room.take(c, sender, (stop) => slides.push(stop));
    if (counts) slides.push(c);
    return counts;
  };
  const wait = (ms: number) => { now += ms; mock.timers.tick(ms); };
  return { room, told, slides, publish, wait };
}

const names = (cues: StreamedCue[]) => cues.map((c) => `${c.play}${c.seq}${c.lost ? ' lost' : c.stop ? ' stop' : ''}`);

test('an admitted cue reaches the devices with its plan, and the memory for one that joins later', (t) => {
  const { room, told, publish, wait } = setup(t);
  const first = start('a', { aliveMs: 4000 });
  assert.ok(publish(first, 1));
  assert.deepEqual(told, [{ ...first, sentAt: 1000 }]);
  wait(1000);
  assert.deepEqual(room.replay(), {
    ...first, sentAt: 2000, replay: true, next: section(0, 8000), ahead: [section(1, 19_000)],
  });
});

test('a cue of somebody who does not lead reaches neither devices, nor FreeShow, nor the memory', (t) => {
  const { room, told, slides, publish } = setup(t);
  publish(start('a'), 1);
  assert.ok(!publish(start('b'), 2));
  assert.ok(!publish(cue('a', 2, { stop: true }), 2));
  assert.deepEqual([names(told), names(slides), room.replay()?.play], [['a1'], ['a1'], 'a']);
});

test('a lost run stops everywhere and frees the lead', (t) => {
  const { told, slides, publish, wait } = setup(t);
  publish(start('a', { aliveMs: 4000 }), 1);
  wait(11_999);
  assert.ok(!publish(start('b'), 2));
  wait(1);
  assert.ok(publish(start('b'), 2));
  assert.ok(!publish(cue('a', 2), 1));
  assert.deepEqual([names(told), names(slides)], [['a1', 'a2 lost', 'b1'], ['a1', 'a2 lost', 'b1']]);
});

test('without aliveMs the plan goes on until somebody takes over after 30 s; the first one can come back later', (t) => {
  const { told, slides, publish, wait } = setup(t);
  publish(start('a'), 1);
  wait(30_000);
  assert.deepEqual(names(told), ['a1']);
  publish(start('b'), 2);
  wait(30_000);
  publish(cue('a', 2), 1);
  const all = ['a1', 'a2 lost', 'b1', 'b2 lost', 'a2'];
  assert.deepEqual([names(told), names(slides)], [all, all]);
});

test('without senders, as in the hub, the run that started last leads', (t) => {
  const { told, publish } = setup(t);
  publish(start('a'), 0);
  publish(start('b'), 0);
  assert.ok(!publish(cue('a', 2), 0));
  assert.deepEqual(names(told), ['a1', 'b1']);
});
