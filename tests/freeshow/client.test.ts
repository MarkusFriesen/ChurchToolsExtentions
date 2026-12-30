import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { LiveSong } from '@/lib/liveTypes';
import { FreeShowError, showNames, showSlides } from '@/lib/server/hub/freeshow/client';
import type { PlayedSection } from '@/lib/pageCue';
import { matchOf, sheetOf, type Match } from '@/lib/server/hub/freeshow/matchCache';
import { findShow } from '@/lib/server/hub/freeshow/songs';

process.env.HUB_MODE = 'offline';
process.env.HUB_FREESHOW_URL = 'http://localhost:5506';

const TEXT = `{title: Lied}
{start_of_verse: Vers 1}
Alles will ich Jesus weihen
{end_of_verse}
{start_of_chorus}
Darum rufen wir laut
{end_of_chorus}`;
const VERSE = 'Alles will ich Jesus weihen';
const CHORUS = 'Darum rufen wir laut';

/** FreeShow: the slides of each show, and how often each action was asked for. */
let shows: Record<string, string[]> = {};
let asked: string[] = [];
let down = false;

globalThis.fetch = async (_url, init) => {
  const { action, id } = JSON.parse(String(init?.body)) as { action: string; id?: string };
  asked.push(action);
  if (down) throw new TypeError('fetch failed');
  const slide = (value: string) => ({ items: [{ lines: [{ text: [{ value }] }] }] });
  const texts = shows[id ?? ''] ?? [];
  const data = action === 'get_shows'
    ? Object.fromEntries(Object.keys(shows).map((key) => [key, { name: 'Lied' }]))
    : {
      settings: { activeLayout: 'l' },
      layouts: { l: { slides: texts.map((_, i) => ({ id: String(i) })) } },
      slides: Object.fromEntries(texts.map((text, i) => [String(i), slide(text)])),
    };
  return Response.json({ data });
};

const firstSlides = (match: Match, section: PlayedSection) =>
  match.pathsFor(section).paths.map(({ slides }) => slides[0]);

const settle = () => new Promise((resolve) => { setTimeout(resolve, 20); });
const song = { title: 'Lied', chordProStatus: 'ok', chordPro: { text: TEXT } } as LiveSong;

beforeEach(() => { asked = []; down = false; });

test('slides that are kept are used at once and read again for the next time', async () => {
  shows = { one: [VERSE, CHORUS] };
  const first = await showSlides('one');
  assert.deepEqual(first, [[VERSE], [CHORUS]]);
  assert.equal(await showSlides('one'), first);
  assert.equal(asked.length, 1);
  // unchanged: the same object
  assert.equal(await showSlides('one', 0), first);
  await settle();
  assert.equal(asked.length, 2);
  assert.equal(await showSlides('one'), first);
  // put in another order
  shows = { one: [CHORUS, VERSE] };
  assert.equal(await showSlides('one', 0), first);
  await settle();
  assert.deepEqual(await showSlides('one'), [[CHORUS], [VERSE]]);
});

test('when FreeShow does not answer, what is kept is used', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'log', () => {});
  shows = { two: [VERSE] };
  const slides = await showSlides('two');
  const names = await showNames();
  down = true;
  // however old they are
  const now = performance.now() + 60 * 60_000;
  t.mock.method(performance, 'now', () => now);
  assert.equal(await showSlides('two'), slides);
  assert.equal(await showNames(true), names);
  assert.equal(asked.length, 4);
  await assert.rejects(showSlides('three'), FreeShowError);
  down = false;
  shows = { two: [CHORUS] };
  assert.deepEqual(await showSlides('two'), [[CHORUS]]); // too old: waited for
});

test('a chord sheet is parsed once, and matched once with the same slides', async () => {
  assert.equal(sheetOf(TEXT), sheetOf(`${TEXT}`));
  const { sections } = sheetOf(TEXT);
  const slides = [[VERSE], [CHORUS]];
  const match = matchOf(sections, slides);
  assert.equal(matchOf(sections, slides), match);
  assert.equal(match.shared, 2);
  assert.deepEqual(firstSlides(match, { kind: 'chorus', index: 1 }), [1]);
  assert.equal(match.pathsFor({ kind: 'chorus', index: 1 }), match.pathsFor({ kind: 'chorus', index: 1 }));
  assert.deepEqual(firstSlides(match, { kind: 'verse', n: 1, index: 0 }), [0]);
  assert.notEqual(matchOf(sections, [[CHORUS], [VERSE]]), match);
});

test('a song finds its show, and the same match until the slides change', async (t) => {
  shows = { x: ['Ganz andere Worte'], y: [VERSE, CHORUS] };
  // long after the tests before: all is read again
  let now = performance.now() + 5 * 60 * 60_000;
  t.mock.method(performance, 'now', () => now);
  const found = await findShow(song);
  assert.equal(found?.showId, 'y');
  now += 5000;
  assert.equal((await findShow(song))?.match, found.match);
  await settle();
  assert.equal((await findShow(song))?.match, found.match);
  shows = { ...shows, y: [CHORUS, VERSE] };
  now += 5000;
  await findShow(song);
  await settle();
  const changed = await findShow(song);
  assert.deepEqual(changed && firstSlides(changed.match, { kind: 'chorus', index: 1 }), [0]);
});
