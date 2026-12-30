import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ByHandNotices } from '@/lib/client/byHandNotices';
import type { ByHandSong } from '@/lib/liveTypes';
import { readCue, startsByHand, type StreamedCue } from '@/lib/pageCue';
import { ByHandWatch } from '@/lib/server/hub/byHand';

const cue = (seq: number, more: Partial<StreamedCue> = {}, play = 'a'): StreamedCue =>
  ({ songId: 1, arrangementId: 1, position: 1, play, seq, ...more });
const byHand: Partial<StreamedCue> = { start: true, sections: [], aliveMs: 4000 };
const verse = { kind: 'verse', n: 1, index: 0 } as const;

/** What the hub page hears, and which starts it raises a notification for. */
function setup(titleOf: () => Promise<string | null> = async () => 'Song') {
  const watch = new ByHandWatch(titleOf);
  const heard: (ByHandSong | null)[] = [];
  const raised: string[] = [];
  const notices = new ByHandNotices();
  const hear = (song: ByHandSong | null) => {
    heard.push(song);
    if (notices.isNew(song) && song) raised.push(song.play);
  };
  hear(watch.song);
  watch.listen(hear);
  const take = async (c: StreamedCue) => { watch.take(7, c); await new Promise(setImmediate); };
  return { watch, heard, raised, take };
}

test('a start without sections passes the check, and only it says that the song is turned by hand', () => {
  assert.deepEqual(readCue(cue(1, byHand)), cue(1, byHand));
  assert.ok(startsByHand(cue(1, byHand)));
  assert.ok(!startsByHand(cue(2, { aliveMs: 4000 })));
  assert.ok(!startsByHand(cue(1, { ...byHand, sections: [verse] })));
  assert.ok(!startsByHand(cue(1, { ...byHand, next: { ...verse, inMs: 1000 } })));
  assert.ok(!startsByHand(cue(1, { ...byHand, stop: true })));
});

test('the hub page hears of the song until it stops, and raises one notification for each start', async () => {
  const { heard, raised, take } = setup();
  await take(cue(1, byHand));
  await take(cue(2, { aliveMs: 4000 }));
  await take(cue(3, byHand)); // the start again
  assert.deepEqual(heard, [null, { play: 'a', title: 'Song' }]);
  await take(cue(4, { stop: true }));
  assert.deepEqual([heard.at(-1), raised], [null, ['a']]);
  await take(cue(1, byHand, 'b'));
  assert.deepEqual(raised, ['a', 'b']);
});

test('none for a song with sections, which also ends the one before; the late stop of that one changes nothing', async () => {
  const { heard, raised, take } = setup();
  await take(cue(1, { start: true, sections: [verse], now: verse }));
  assert.deepEqual(heard, [null]);
  await take(cue(1, byHand, 'b'));
  await take(cue(1, { start: true, sections: [verse], now: verse }, 'c'));
  assert.equal(heard.at(-1), null);
  await take(cue(1, byHand, 'd'));
  await take(cue(2, { stop: true }, 'b'));
  assert.deepEqual(heard.at(-1), { play: 'd', title: 'Song' });
  assert.deepEqual(raised, ['b', 'd']);
});

test('a click that falls silent and goes on raises no second notification', async () => {
  const { heard, raised, take } = setup();
  await take(cue(1, byHand));
  await take(cue(2, { stop: true, lost: true }));
  assert.equal(heard.at(-1), null);
  await take(cue(2, { aliveMs: 4000 }));
  assert.deepEqual([heard.at(-1)?.play, raised], ['a', ['a']]);
});

test('nothing for a song that is not in the event, or that is over before its title is known', async () => {
  const unknown = setup(async () => null);
  await unknown.take(cue(1, byHand));
  assert.deepEqual(unknown.heard, [null]);
  const { watch, heard } = setup();
  watch.take(7, cue(1, byHand));
  watch.take(7, cue(2, { stop: true }));
  await new Promise(setImmediate);
  assert.deepEqual(heard, [null]);
});

test('a page opened, or connected again, while the song plays shows it without a notification', () => {
  const song = { play: 'a', title: 'Song' };
  const opened = new ByHandNotices();
  assert.deepEqual([song, song, null, song].map((heard) => opened.isNew(heard)), [false, false, false, false]);
  assert.equal(opened.isNew({ ...song, play: 'b' }), true);
  const before = new ByHandNotices();
  assert.deepEqual([before.isNew(null), before.isNew(song), before.isNew(song)], [false, true, false]);
});
