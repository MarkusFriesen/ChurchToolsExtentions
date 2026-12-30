import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChordPro } from '@/lib/chordpro/parse';
import { sharedSections, slidesFor } from '@/lib/server/hub/freeshow/match';
import { showTextOf } from '@/lib/server/hub/freeshow/showText';
import { SHEET } from './sheet';
import { NOTES, PARTS, REPEATS } from './songs';

test('text of a show: a block per section, words only', () => {
  const show = showTextOf('275 - Lied', SHEET);
  assert.equal(show?.text, `Title: 275 - Lied
Artist: Jemand
CCLI: 123

[intro]

[verse]
Alles will ich Jesus weihen,
Herr: nichts mehr
will ich nennen mein

Alles will ich Jesus weihen,
Herr: nichts mehr
will ich nennen mein

[chorus]
Darum rufen wir laut
Darum rufen wir laut

König der Könige

[verse]
Alles will ich Jesus weihen,
all mein Herze zu ihm sich
geneigt - ja, Hosi-anna

[chorus]
Darum rufen wir laut
Darum rufen wir laut

König der Könige

[Post-Chorus]
Halleluja dem Herrn – ja`);
  // the block after the refrain has no heading: it goes on with it
  assert.equal(show?.sections.length, parseChordPro(SHEET).sections.length - 1);
});

test('text of a show: none without words', () => {
  assert.equal(showTextOf('Lied', '{title: Lied}\n{comment: Intro}\n[G] [D]'), null);
  assert.equal(showTextOf('Lied', ''), null);
});

const starts = (...args: Parameters<typeof slidesFor>) => slidesFor(...args).map(({ slides }) => slides[0]);

test('every section of an imported show is found', () => {
  const { sections } = parseChordPro(SHEET);
  const slides = showTextOf('Lied', SHEET)?.slides ?? [];
  assert.deepEqual(starts({ kind: 'intro' }, sections, slides), [0]);
  assert.deepEqual(starts({ kind: 'verse', n: 1 }, sections, slides), [1]);
  assert.deepEqual(starts({ kind: 'chorus' }, sections, slides), [3, 6]);
  assert.deepEqual(starts({ kind: 'verse', n: 2 }, sections, slides), [5]);
  // all but the intro, the recalled chorus, and the block that goes on with the refrain
  assert.equal(sharedSections(sections, slides), sections.length - 3);
});

/** Where the slides of a section start, and how many they are. */
const stretches = (...args: Parameters<typeof slidesFor>) =>
  slidesFor(...args).map(({ slides, letters }) => [slides[0], letters.length]);

const lines = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `Zeile ${from + i}`);

test('text of a show: further slides of a section have no heading, and nothing FreeShow takes for one', () => {
  const sheet = `{start_of_chorus}
${lines(3).join('\n')}

Tag
Zeile 5
Zeile 6
{end_of_chorus}
{comment: Vers 1}
${lines(4, 11).join('\n')}
Halleluja: x2
${lines(3, 16).join('\n')}
{chorus}`;
  const show = showTextOf('Lied', sheet);
  const chorus = '[chorus]\nZeile 1\nZeile 2\nZeile 3\n\nTag.\nZeile 5\nZeile 6';
  const verse = `[verse]\n${lines(4, 11).join('\n')}\n\nHalleluja\nHalleluja\n\n${lines(3, 16).join('\n')}`;
  assert.equal(show?.text, ['Title: Lied', chorus, verse, chorus].join('\n\n'));
  const { sections } = parseChordPro(sheet);
  assert.deepEqual(stretches({ kind: 'chorus' }, sections, show.slides), [[0, 2], [5, 2]]);
  assert.deepEqual(stretches({ kind: 'verse', n: 1 }, sections, show.slides), [[2, 3]]);
});

test('repeats are written out, below the one heading of the section, and no slide has two parts', () => {
  const { A, B, C, D } = PARTS;
  const show = showTextOf('Lied', REPEATS);
  assert.deepEqual(show?.sections, [[...A, ...A, ...B], [...C, ...D, ...D]]);
  assert.equal(show.text.match(/^\[.*\]$/gm)?.length, 2);
  assert.doesNotMatch(show.text, /[|(]|:$/m);
  // what is repeated and fits on one slide does not come alone
  const rows = (text: string) => showTextOf('Lied', `{c: Vers 1}\n${text}`)?.slides.map((slide) => slide.join('/'));
  assert.deepEqual(rows('Zeile 1\nHalleluja (3x)\nZeile 2'), ['Zeile 1', 'Halleluja/Halleluja/Halleluja', 'Zeile 2']);
  assert.deepEqual(rows('Zeile 1\nHalleluja (5x)'), ['Zeile 1', ...Array<string>(5).fill('Halleluja')]);
});

test('notes for the band: no slide has them, and a section with nothing else has an empty one', () => {
  const show = showTextOf('Lied', NOTES);
  const twice = ['Komm mit mir in', 'das Tal hinunter'];
  assert.deepEqual(show?.sections, [
    [['Grün ist der Garten', 'im Sommerwind', 'Rot sind die Rosen am Tor']],
    [[]],
    [['Regen fällt auf die Blätter', 'Tropft in das trockene', 'Land (Halleluja)']],
    [[]],
    [[...twice, ...twice], ['Bis zum Fluss']],
    [[]],
  ]);
});

test('a real chorus with long lines: equal slides, which are found again', () => {
  const sheet = `{comment: Chorus}
Denn er ist der Löwe der Löwe von Juda
Sein Brüllen ist mächtig er kämpft unsre Kämpfe
Und jeder wird sich vor ihm beugen
Denn er ist das Lamm ge-[E]schlachtet für uns
Für die Sünden der Welt und sein Blut be-[A]freit
Und jeder wird sich beugen vor dem Löwen und dem Lamm
Jeder wird sich vor ihm beugen`;
  const slides = showTextOf('Lied', sheet)?.slides ?? [];
  assert.deepEqual(slides, [
    ['Denn er ist der Löwe', 'der Löwe von Juda', 'Sein Brüllen ist mächtig', 'er kämpft unsre Kämpfe'],
    ['Und jeder wird sich', 'vor ihm beugen', 'Denn er ist das Lamm', 'geschlachtet für uns'],
    ['Für die Sünden der Welt', 'und sein Blut befreit'],
    ['Und jeder wird sich beugen', 'vor dem Löwen und dem Lamm', 'Jeder wird sich vor ihm beugen'],
  ]);
  const { sections } = parseChordPro(sheet);
  assert.deepEqual(slidesFor({ kind: 'chorus' }, sections, slides), [{ slides: [0, 1, 2, 3], letters: [70, 62, 37, 68] }]);
});
