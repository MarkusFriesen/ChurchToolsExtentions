import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { parseChordPro } from '@/lib/chordpro/parse';
import { readByLength } from '@/lib/server/hub/freeshow/readings';
import { showTextOf } from '@/lib/server/hub/freeshow/showText';
import { playTrack, timed, type TrackSection } from './clickRun';
import { EARLIER, PARTS, REPEATS } from './songs';

const track = (...sections: [name: string, bars: number, words?: string][]): TrackSection[] =>
  sections.map(([name, bars, words]) => ({ name, bars, words }));
const slidesOf = (sheet: string) => showTextOf('Lied', sheet)?.slides ?? [];

/** Verse 1 is A A B in the sheet, and sung as A, later as A B, and at the end as A again. Verse 2 is C D D. */
const TRACK = track(
  ['intro', 7], ['verse 1', 8], ['instrumental', 4], ['verse 1', 15], ['instrumental', 4], ['verse 2', 23],
  ['instrumental', 7], ['verse 1', 8], ['ending', 2],
);

/** Four lines that are like no others, by a letter. */
const part = (letter: string, lines = 4) =>
  Array.from({ length: lines }, (_, i) => `${letter}${'aeio'[i % 4]} singt ${letter}${'uaei'[i % 4]}m Morgen`).join('\n');

/** What is sung in each section by the lengths, as the letters of the parts; '?': there is no choice. */
function readingOf(sheet: string, sections: readonly TrackSection[]): string[] {
  const texts = readByLength(timed(sections), parseChordPro(sheet).sections);
  return sections.map((_, i) => texts.get(i)
    ?.map((text) => text.split('\n').map((line) => line[0]).join('').replace(/(.)\1{3}/g, '$1')).join(' or ') ?? '?');
}

test('the lengths tell how much of the verse is sung, and the slides follow it', async (t) => {
  // the show is A A B, C D D, where D has two slides
  const { A, B, C, D } = PARTS;
  assert.deepEqual(slidesOf(REPEATS), [A, A, B, C, D, D].flat());
  assert.deepEqual(await playTrack(t, REPEATS, slidesOf(REPEATS), TRACK), [
    '-', '1', '1', '2 3@7.3', '3', '4 5@7.3 6@11.7 7@15.2 8@19.6', '8', '1', '1',
  ]);
});

test('a show without the repeats written out: it goes back to the first slide of what is repeated', async (t) => {
  const shown = await playTrack(t, REPEATS, EARLIER.REPEATS.flat(), TRACK);
  const slides = shown.map((section) => section.replace(/@[\d.]+/g, ''));
  assert.deepEqual(slides, ['-', '1 2', '2', '1 2 3', '3', '4 5 6 5 6', '6', '1 2', '2']);
});

test('sections that are repeated or skipped live keep what is sung in them', async (t) => {
  const played = [0, 1, 1, 5, 3, 8];
  const slides = (await playTrack(t, REPEATS, slidesOf(REPEATS), TRACK, { played }))
    .map((section) => section.replace(/@[\d.]+/g, ''));
  // verse 1 again: the second of the two slides with the same words
  assert.deepEqual(slides, ['-', '1', '2', '4 5 6 7 8', '2 3', '3']);
});

test('a hub that starts in the middle of the song', async (t) => {
  const shown = await playTrack(t, REPEATS, slidesOf(REPEATS), TRACK, { joinAt: 2 });
  assert.deepEqual(shown, ['1', '2 3@7.3', '3', '4 5@7.3 6@11.7 7@15.2 8@19.6', '8', '1', '1']);
  mock.timers.reset();
  // how long the section lasts that sounds already is not known: its first slide
  assert.equal((await playTrack(t, REPEATS, slidesOf(REPEATS), TRACK, { joinAt: 5 }))[0], '4');
});

test('own words of the sections count more than their lengths', async (t) => {
  const { A, B, C, D } = PARTS;
  const words = (...parts: string[][][]) => parts.flat(2).join('\n');
  const own = track(
    ['verse 1', 8, words(A, B)], ['verse 1', 15, words(A)], ['verse 2', 23, `Wohl ${words(C, D)}, ja`],
    // the click has a part that the sheet has not
    ['tag', 4, words(D).split('\n').slice(3).join(' ')], ['ending', 2],
  );
  const slides = (await playTrack(t, REPEATS, slidesOf(REPEATS), own)).map((s) => s.replace(/@[\d.]+/g, ''));
  assert.deepEqual(slides, ['2 3', '1', '4 5 6', '8', '8']);
});

test('own words: of two choruses that differ in one word the right one, also twice in a row', async (t) => {
  const chorus = (word: string) => `Ich will dich ${word} jeden Tag\nAlle meine Lieder sind für dich`;
  const [first, second] = [chorus('loben'), chorus('lieben')];
  const lines = 'Morgens geht die Sonne auf\nAbends geht sie wieder';
  const sheet = `Vers 1\n${lines}\n\nRefrain 1\n${first}\n\nRefrain 2\n${second}`;
  assert.equal(slidesOf(sheet).length, 3);
  const song = track(
    ['verse 1', 8, lines], ['chorus 1', 8, first], ['chorus 1', 8, first], ['chorus 2', 8, second],
    ['chorus 2', 8, second], ['chorus 1', 8, first], ['ending', 1],
  );
  assert.deepEqual(await playTrack(t, sheet, slidesOf(sheet), song), ['1', '2', '2', '3', '3', '2', '2']);
});

test('own words that are in no slide do not count', async (t) => {
  const other = TRACK.map((section) => ({ ...section, words: 'Something else in another language is sung here' }));
  const shown = await playTrack(t, REPEATS, slidesOf(REPEATS), other);
  assert.deepEqual([shown[1], shown[3]], ['1', '2 3@7.3']);
});

test('lengths: the plain reading, unless another one fits clearly better', () => {
  const sheet = `Vers 1\n|: ${part('A')} :|\n${part('B')}\n\nRefrain\n${part('R', 8)}\n\nVers 2\n|: ${part('C')} :|\n${part('D')}`;
  const song = (...verses: number[]) =>
    track(['verse 1', verses[0]], ['chorus', 16], ['verse 2', verses[1]], ['chorus', 17], ['ending', 1]);
  assert.deepEqual(readingOf(sheet, song(24, 24)), ['AAB', '?', 'CCD', '?', '?']);
  // a pickup, and a bar more at the end
  assert.deepEqual(readingOf(sheet, song(23, 26)), ['AAB', '?', 'CCD', '?', '?']);
  // the band plays no repeat
  assert.deepEqual(readingOf(sheet, song(16, 16)), ['AB', '?', 'CD', '?', '?']);
  assert.deepEqual(readingOf(sheet, song(8, 24)), ['A', '?', 'CCD', '?', '?']);
  // no other section says how fast it is
  assert.deepEqual(readingOf(sheet, track(['verse 1', 16], ['ending', 1])), ['AAB', '?']);
});

test('lengths: what is left goes on in the next section of the same name, then it starts again', () => {
  const sheet = `Vers 1\n${part('A')}\n|: ${part('B')} :|\n\nRefrain\n${part('R', 8)}`;
  const song = track(['verse 1', 16], ['chorus', 16], ['verse 1', 8], ['chorus', 16], ['verse 1', 24], ['ending', 1]);
  // A is as long as what is left: when in doubt it starts again
  assert.deepEqual(readingOf(sheet, song), ['AB', '?', 'A', '?', 'ABB', '?']);
  const longer = sheet.replace(part('B'), `${part('B')}\n${part('C')}`);
  const further = track(['verse 1', 24], ['chorus', 16], ['verse 1', 16], ['chorus', 16], ['verse 1', 40], ['ending', 1]);
  assert.deepEqual(readingOf(longer, further), ['ABC', '?', 'BC', '?', 'ABCBC', '?']);
});

test('lengths: a repeat in the chorus, and a tempo change', () => {
  const sheet = `Vers 1\n${part('A')}\n\nRefrain\n${part('R')}\n|: ${part('S')} :|\n\nVers 2\n${part('B')}`;
  const song = (...bars: number[]) => track(
    ['verse 1', 8], ['chorus', bars[0]], ['verse 2', 8], ['chorus', bars[1]], ['chorus', bars[2]], ['ending', 1],
  );
  assert.deepEqual(readingOf(sheet, song(24, 24, 24)), ['?', 'RSS', '?', 'RSS', 'RSS', '?']);
  assert.deepEqual(readingOf(sheet, song(16, 24, 24)), ['?', 'RS', '?', 'RSS', 'RSS', '?']);
  // the last chorus is slower
  assert.deepEqual(readingOf(sheet, song(16, 24, 28)), ['?', 'RS', '?', 'RSS', 'RSS', '?']);
});

test('lengths: first and second ending', () => {
  const sheet = `Vers 1\n${part('A', 8)}\n\nRefrain\n${part('R')}\n(1.) ${part('S')}\n(2.) ${part('T')}`;
  const song = track(['verse 1', 16], ['chorus', 16], ['verse 1', 16], ['chorus', 16], ['chorus', 32], ['ending', 1]);
  assert.deepEqual(readingOf(sheet, song), ['?', 'RS', '?', 'RT', 'RSRT', '?']);
});

test('lengths: they do not choose between sections with other words', async (t) => {
  const long = part('S').replaceAll('Morgen', 'schönen Morgen');
  const choruses = `Vers 1\n${part('A')}\n\nRefrain\n${part('R')}\n\nVers 2\n${part('B')}\n\nRefrain\n${long}`;
  const song = track(['verse 1', 8], ['chorus', 8], ['verse 2', 8], ['chorus', 8], ['ending', 1]);
  const first = (shown: string[]) => shown.map((section) => section.split(' ')[0]);
  const [, , three, four] = first(await playTrack(t, choruses, slidesOf(choruses), song));
  assert.deepEqual([three, four], ['3', '4']);
  mock.timers.reset();
  const verses = `Vers\n${part('A')}\n\nVers\n${long}\n\nVers\n${part('B')}`;
  const slides = slidesOf(verses);
  const starts = ['Aa', 'Sa', 'Ba'].map((word) => String(slides.findIndex(([row]) => row.startsWith(word)) + 1));
  const sung = first(await playTrack(t, verses, slides, track(['verse', 8], ['verse', 8], ['verse', 8], ['ending', 1])));
  assert.deepEqual(sung.slice(0, 3), starts);
  // but how much of each is sung
  const repeated = choruses.replace(part('R'), `|: ${part('R')} :|`);
  assert.deepEqual(readingOf(repeated, song), ['?', 'S or R', '?', 'S or R', '?']);
});

test('lengths: of a short and a long version of the chorus the one that fits', () => {
  const sheet = `Vers\n${part('A')}\n\nChorus 1\n${part('R')}\n\nChorus 2\n${part('R')}\n${part('S')}`;
  const song = track(['verse', 8], ['chorus', 8], ['verse', 8], ['chorus', 16], ['chorus', 16], ['ending', 1]);
  assert.deepEqual(readingOf(sheet, song), ['?', 'R', '?', 'RS', 'RS', '?']);
});
