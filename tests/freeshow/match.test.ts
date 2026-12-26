import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChordPro } from '@/lib/chordpro/parse';
import { pickSlide, sharedSections, slidesFor } from '@/lib/server/hub/freeshow/match';
import { readShowNames, readSlides } from '@/lib/server/hub/freeshow/show';
import { lettersOf, sameLetters } from '@/lib/server/hub/freeshow/text';

const same = (a: string, b: string) => sameLetters(lettersOf(a), lettersOf(b));

const SHEET = parseChordPro(`{title: Test}
{start_of_verse: Intro}
[G] [D]
{end_of_verse}
{start_of_verse: Vers 1}
[G]Alles will ich Jesus weihen,
nichts mehr will ich [D]nennen mein.
{end_of_verse}
{start_of_chorus}
Darum rufen wir laut:
König der Könige
{end_of_chorus}
{start_of_verse: Vers 2}
Alles will ich Jesus weihen,
all mein Herz zu ihm sich neigt.
{end_of_verse}
{start_of_verse: Vers 3}
Oh
dies ist die letzte Strophe
{end_of_verse}`).sections;

const SLIDES = [
  ['      '],
  ['Alles will   ich Jesus weihen,', 'nichts mehr will  ich nennen mein.'],
  ['Darum rufen wir laut:', 'K\uFFFDnig der K\uFFFDnige'],
  ['Alles will ich Jesus weihen,', 'all mein Herz zu ihm sich neigt.'],
  ['Darum rufen wir laut:', 'K\uFFFDnig der K\uFFFDnige'],
  ['Ohne dich'],
];

test('titles: case, accents, punctuation and lost letters do not matter', () => {
  assert.ok(same('Der K\uFFFDnig kommt (Hosianna)', 'der König kommt - Hosianna'));
  assert.ok(same('Du ließest', 'DU LIESSEST'));
  assert.ok(same('Du lie\uFFFDest', 'Du ließest'));
  assert.ok(same('Schöpfung', 'Scho\u0308pfung'));
  assert.ok(!same('Dann auch ich 2', 'Dann auch ich'));
  assert.ok(!same('\uFFFD\uFFFD', 'Велик Господь'));
  assert.ok(!same('', '!'));
});

test('sections: by their words, verses that begin alike are told apart', () => {
  assert.deepEqual(slidesFor({ kind: 'verse', n: 1 }, SHEET, SLIDES), [1]);
  assert.deepEqual(slidesFor({ kind: 'verse', n: 2 }, SHEET, SLIDES), [3]);
  assert.deepEqual(slidesFor({ kind: 'chorus' }, SHEET, SLIDES), [2, 4]);
});

test('sections: nothing instead of something wrong', () => {
  assert.deepEqual(slidesFor({ kind: 'verse', n: 3 }, SHEET, SLIDES), []);
  assert.deepEqual(slidesFor({ kind: 'bridge' }, SHEET, SLIDES), []);
  // no words, and the number of slides is another one
  assert.deepEqual(slidesFor({ kind: 'intro' }, SHEET, SLIDES), []);
  assert.equal(sharedSections(SHEET, [['Ganz andere Worte'], ['noch mehr davon']]), 0);
});

test('sections: by their place when there is a slide for each', () => {
  const slides = SLIDES.slice(0, 5);
  slides[4] = ['Jetzt mit einem anderen Anfang'];
  assert.equal(SHEET.length, slides.length);
  assert.deepEqual(slidesFor({ kind: 'intro' }, SHEET, slides), [0]);
  // it has words, and they are on no slide
  assert.deepEqual(slidesFor({ kind: 'verse', n: 3 }, SHEET, slides), []);
});

test('sections: a verse the show does not have shows nothing, though the number of slides is the same', () => {
  const sheet = parseChordPro(`{start_of_verse: Verse 1}
Amazing grace, how sweet the sound
{end_of_verse}
{start_of_verse: Verse 2}
Through many dangers, toils and snares
{end_of_verse}
{start_of_chorus}
My chains are gone, I've been set free
{end_of_chorus}`).sections;
  const slides = [['Amazing grace, how sweet the sound'], ["My chains are gone, I've been set free"], ['Something else']];
  assert.equal(sheet.length, slides.length);
  assert.deepEqual(slidesFor({ kind: 'verse', n: 1 }, sheet, slides), [0]);
  assert.deepEqual(slidesFor({ kind: 'verse', n: 2 }, sheet, slides), []);
  assert.deepEqual(slidesFor({ kind: 'chorus' }, sheet, slides), [1]);
});

test('sections: a slide with only the first part of the section', () => {
  const slides = [['Alles will ich'], ['Darum rufen'], ['Alles will ich Jesus weihen,'], ['all mein Herz']];
  assert.deepEqual(slidesFor({ kind: 'verse', n: 2 }, SHEET, slides), [2]);
});

test('repeated slides: the next one after the screen, else the first', () => {
  assert.equal(pickSlide([2, 4], null), 2);
  assert.equal(pickSlide([2, 4], 3), 4);
  assert.equal(pickSlide([2, 4], 0), 2);
  assert.equal(pickSlide([2, 4], 4), 2);
  assert.equal(pickSlide([], 4), null);
});

test('answers of FreeShow: slides in its order, with the ones below', () => {
  const line = (value: string) => ({ items: [{ lines: [{ text: [{ value }] }] }] });
  const show = {
    settings: { activeLayout: 'l' },
    layouts: { l: { slides: [{ id: 'b' }, { id: 'gone' }, { id: 'a' }, { id: 'b' }] } },
    slides: { a: { ...line('A'), children: ['c'] }, b: line('B'), c: line('{eov}') },
  };
  assert.deepEqual(readSlides(show), [['B'], ['A'], [], ['B']]);
  assert.deepEqual(readSlides(null), []);
  assert.deepEqual(readSlides({ slides: {}, layouts: {}, settings: {} }), []);
  assert.deepEqual(readShowNames({ x: { name: 'X' }, y: null }), [{ id: 'x', name: 'X' }]);
});
