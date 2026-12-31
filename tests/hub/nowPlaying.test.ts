import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ByHandNotices } from '@/lib/client/byHandNotices';
import type { NowPlaying } from '@/lib/liveTypes';
import { readCue, startsByHand, type StreamedCue } from '@/lib/pageCue';
import { NowPlayingWatch } from '@/lib/server/hub/nowPlaying';

const cue = (seq: number, more: Partial<StreamedCue> = {}, play = 'a'): StreamedCue =>
  ({ songId: 1, arrangementId: 1, position: 1, play, seq, ...more });
const byHand: Partial<StreamedCue> = { start: true, sections: [], aliveMs: 4000 };
const verse = { kind: 'verse', n: 1, index: 0 } as const;
const chorus = { kind: 'chorus', index: 1 } as const;
const sections = [{ kind: 'verse', n: 1 }, { kind: 'chorus' }] as const;

/** What the hub page hears, and which starts it raises a notification for. */
function setup(titleOf: () => Promise<string | null> = async () => 'Song') {
  let at = 1000;
  const watch = new NowPlayingWatch(titleOf, () => at);
  const heard: (NowPlaying | null)[] = [];
  const raised: string[] = [];
  const notices = new ByHandNotices();
  const hear = (song: NowPlaying | null) => {
    heard.push(song);
    if (notices.isNew(song) && song) raised.push(song.play);
  };
  hear(watch.song);
  watch.listen(hear);
  const take = async (c: StreamedCue, after = 0) => {
    at += after;
    watch.take(7, c);
    await new Promise(setImmediate);
  };
  return { watch, heard, raised, take, wait: (ms: number) => { at += ms; } };
}
const plays = (song: NowPlaying | null | undefined) => song && `${song.play} ${song.title}${song.byHand ? ' by hand' : ''}`;

test('a start without sections passes the check, and only it says that the song is turned by hand', () => {
  assert.deepEqual(readCue(cue(1, byHand)), cue(1, byHand));
  assert.ok(startsByHand(cue(1, byHand)));
  assert.ok(!startsByHand(cue(2, { aliveMs: 4000 })));
  assert.ok(!startsByHand(cue(1, { ...byHand, sections: [verse] })));
  assert.ok(!startsByHand(cue(1, { ...byHand, next: { ...verse, inMs: 1000 } })));
  assert.ok(!startsByHand(cue(1, { ...byHand, stop: true })));
});

test('a song without sections shows until it stops, and raises one notification for each start', async () => {
  const { heard, raised, take } = setup();
  await take(cue(1, byHand));
  await take(cue(2, { aliveMs: 4000 }));
  await take(cue(3, byHand)); // the start again
  assert.deepEqual(heard.map(plays), [null, 'a Song by hand']);
  await take(cue(4, { stop: true }));
  assert.deepEqual([heard.at(-1), raised], [null, ['a']]);
  await take(cue(1, byHand, 'b'));
  assert.deepEqual(raised, ['a', 'b']);
});

test('a song with sections: the count-in, what sounds, what comes next and when; no notification', async () => {
  const { heard, raised, take } = setup();
  const next = { ...verse, inMs: 2000 };
  await take(cue(1, { start: true, sections: [...sections], next, ahead: [{ ...chorus, inMs: 12_000 }] }));
  const song = { play: 'a', title: 'Song', byHand: false };
  assert.deepEqual(heard.at(-1), { ...song, now: null, next: verse, sinceMs: 0, untilMs: 2000 });
  await take(cue(2, { now: verse, next: { ...chorus, inMs: 10_000 } }), 2000);
  assert.deepEqual(heard.at(-1), { ...song, now: verse, next: chorus, sinceMs: 0, untilMs: 10_000 });
  await take(cue(3, { now: chorus }), 10_000);
  assert.deepEqual(heard.at(-1), { ...song, now: chorus, next: null, sinceMs: 0, untilMs: null });
  assert.deepEqual([heard.length, raised], [4, []]);
});

test('the page hears again only when the next section starts at another time than it thinks', async () => {
  const { heard, take } = setup();
  await take(cue(1, { start: true, sections: [...sections], now: verse, next: { ...chorus, inMs: 10_000 } }));
  await take(cue(2, { now: verse, next: { ...chorus, inMs: 6040 } }), 4000);
  assert.equal(heard.length, 2);
  await take(cue(3, { now: verse, next: { ...chorus, inMs: 3000 } }), 1000); // faster now
  assert.deepEqual([heard.length, heard.at(-1)?.sinceMs, heard.at(-1)?.untilMs], [3, 5000, 3000]);
});

test('a page that opens in the middle of a section learns how far it is', async () => {
  const { watch, take, wait } = setup();
  await take(cue(1, { start: true, sections: [...sections], now: verse, next: { ...chorus, inMs: 10_000 } }));
  wait(7000);
  assert.deepEqual([watch.song?.sinceMs, watch.song?.untilMs], [7000, 3000]);
  wait(4000); // the cue of the next section is late
  assert.equal(watch.song?.untilMs, 0);
});

test('another song takes over without a gap; the late stop of the one before changes nothing', async () => {
  const { heard, raised, take } = setup();
  await take(cue(1, { start: true, sections: [verse], now: verse }));
  await take(cue(1, byHand, 'b'));
  await take(cue(1, { start: true, sections: [verse], now: verse }, 'c'));
  assert.deepEqual(heard.map(plays), [null, 'a Song', 'b Song by hand', 'c Song']);
  await take(cue(1, byHand, 'd'));
  await take(cue(2, { stop: true }, 'b'));
  assert.equal(plays(heard.at(-1)), 'd Song by hand');
  assert.deepEqual(raised, ['b', 'd']);
});

test('a click that falls silent and goes on raises no second notification', async () => {
  const { heard, raised, take } = setup();
  await take(cue(1, byHand));
  await take(cue(2, { stop: true, lost: true }));
  assert.equal(heard.at(-1), null);
  await take(cue(2, { aliveMs: 4000 }));
  assert.deepEqual([plays(heard.at(-1)), raised], ['a Song by hand', ['a']]);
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
  const song = { play: 'a', byHand: true };
  const opened = new ByHandNotices();
  assert.deepEqual([song, song, null, song].map((heard) => opened.isNew(heard)), [false, false, false, false]);
  assert.equal(opened.isNew({ ...song, play: 'b' }), true);
  const before = new ByHandNotices();
  assert.deepEqual([before.isNew(null), before.isNew(song), before.isNew(song)], [false, true, false]);
});
