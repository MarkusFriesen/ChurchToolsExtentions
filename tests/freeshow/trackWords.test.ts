import assert from 'node:assert/strict';
import { beforeEach, test, type TestContext } from 'node:test';
import type { LiveCue, PlayedSection } from '@/lib/pageCue';
import { askForWords, ownWords } from '@/lib/server/hub/freeshow/trackWords';

process.env.HUB_MODE = 'offline';
process.env.HUB_CLICKTRACK_URL = 'http://localhost:4301';

const WORDS = 'Alles will ich\nJesus weihen';
const setlist = (words = WORDS) => ({ songs: [{
  songId: 7, arrangementId: 8, position: 2,
  track: { sections: [{ kind: 'intro', bars: 4 }, { kind: 'verse', n: 1, bars: 8, lyrics: words }] },
}, { songId: 9, arrangementId: 9, track: null }] });

let answer: () => Response | Promise<Response> = () => Response.json(setlist());
let asked: string[] = [];
globalThis.fetch = async (url) => {
  asked.push(String(url));
  return answer();
};

const cue = { songId: 7, arrangementId: 8 } as LiveCue;
const verse: PlayedSection = { kind: 'verse', n: 1, index: 1 };
const settle = () => new Promise((resolve) => { setTimeout(resolve, 10); });
/** What is kept of an event must not get into the next test. */
let event = 0;

beforeEach(() => {
  event++;
  asked = [];
  answer = () => Response.json(setlist());
});

function clock(t: TestContext) {
  let now = performance.now();
  t.mock.method(performance, 'now', () => now);
  return (ms: number) => { now += ms; };
}

test('the words come meanwhile, nobody waits for them, and ClickTrack is asked once', async () => {
  assert.equal(ownWords(event, cue, verse), null);
  assert.equal(ownWords(event, cue, verse), null);
  await settle();
  assert.equal(ownWords(event, cue, verse), WORDS);
  assert.deepEqual(asked, [`http://localhost:4301/api/events/${event}/setlist`]);
});

test('only for the same section of the same song', async () => {
  askForWords(event);
  await settle();
  assert.equal(ownWords(event, { ...cue, arrangementId: 9 }, verse), null);
  assert.equal(ownWords(event, cue, { kind: 'intro', index: 0 }), null);
  // the phone plays another version of the track
  assert.equal(ownWords(event, cue, { ...verse, n: 2 }), null);
  assert.equal(ownWords(event, cue, { ...verse, index: 5 }), null);
});

test('click tracks that are handed over later or again are found; if ClickTrack stops, what is known stays', async (t) => {
  const wait = clock(t);
  answer = () => new Response(null, { status: 404 });
  askForWords(event);
  await settle();
  assert.equal(ownWords(event, cue, verse), null);
  answer = () => Response.json(setlist());
  wait(61_000);
  askForWords(event);
  await settle();
  assert.equal(ownWords(event, cue, verse), WORDS);
  for (const broken of [
    () => { throw new TypeError('fetch failed'); }, () => new Response('nothing'), () => new Response(null, { status: 401 }),
  ]) {
    answer = broken;
    wait(61_000);
    askForWords(event);
    await settle();
    assert.equal(ownWords(event, cue, verse), WORDS);
  }
  answer = () => Response.json(setlist('Neue Worte'));
  wait(61_000);
  askForWords(event);
  await settle();
  assert.equal(ownWords(event, cue, verse), 'Neue Worte');
  assert.equal(asked.length, 6);
});

test('answers of any other shape are none', async () => {
  for (const other of [null, [], { songs: [null, { songId: 7, arrangementId: 8 }] }, { songs: 5 }]) {
    event++;
    answer = () => Response.json(other);
    askForWords(event);
    await settle();
    assert.equal(ownWords(event, cue, verse), null);
  }
});

test('without ClickTrack on this computer nobody is asked', () => {
  delete process.env.HUB_CLICKTRACK_URL;
  assert.equal(ownWords(event, cue, verse), null);
  assert.deepEqual(asked, []);
  process.env.HUB_CLICKTRACK_URL = 'http://localhost:4301';
});
