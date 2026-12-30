import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChordPro } from '@/lib/chordpro/parse';
import { nameOfSection } from '@/lib/chordpro/sectionNames';
import { pickSlide, sharedSections, slidesFor as findSlides } from '@/lib/server/hub/freeshow/match';
import { readShowNames, readSlides } from '@/lib/server/hub/freeshow/show';
import { showTextOf } from '@/lib/server/hub/freeshow/showText';
import { lettersOf, sameLetters } from '@/lib/server/hub/freeshow/text';
import { EARLIER, NOTES, REPEATS } from './songs';

/** Where the slides of a section start. */
const slidesFor = (...args: Parameters<typeof findSlides>) => findSlides(...args).map(({ slides }) => slides[0]);
/** And how many they are. */
const stretchesFor = (...args: Parameters<typeof findSlides>) =>
  findSlides(...args).map(({ slides, letters }) => ({ at: slides[0], count: letters.length }));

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

const LONG = parseChordPro(`{start_of_verse: Intro}
[G]
{end_of_verse}
{start_of_verse: Vers 1}
Alles will ich Jesus weihen
nichts mehr will ich nennen mein
Leib und Seele, Gut und Habe
alles soll sein eigen sein
(Wiederholen)
{end_of_verse}
{start_of_chorus}
Darum rufen wir laut
Darum rufen wir laut
{end_of_chorus}
{start_of_verse: Vers 2}
Alles will ich Jesus weihen
nichts mehr will ich nennen mein
König, dir gehört mein Leben
{end_of_verse}`).sections;
const V1 = [['Alles will ich Jesus weihen', 'nichts mehr will ich nennen mein'], ['Leib und Seele, Gut', 'und Habe', 'alles soll sein eigen sein']];
const V2 = [V1[0], ['König, dir gehört mein Leben']];
const C = [['Darum rufen wir laut'], ['Darum rufen wir laut']];

test('stretches: the slides that go on with the section belong to it, those of the next one do not', () => {
  const slides = [[], ...V1, ...C, ...V2, ...C];
  assert.deepEqual(stretchesFor({ kind: 'verse', n: 1 }, LONG, slides), [{ at: 1, count: 2 }]);
  // the first slides of both verses are alike: the second ones tell
  assert.deepEqual(stretchesFor({ kind: 'verse', n: 2 }, LONG, slides), [{ at: 5, count: 2 }]);
  assert.deepEqual(stretchesFor({ kind: 'chorus' }, LONG, slides), [{ at: 3, count: 2 }, { at: 7, count: 2 }]);
});

test('stretches: twice the same section in a row is two stretches', () => {
  const slides = [...C, ...C];
  assert.deepEqual(stretchesFor({ kind: 'chorus' }, LONG, slides), [{ at: 0, count: 2 }, { at: 2, count: 2 }]);
});

test('stretches: an empty slide or other words end them', () => {
  assert.deepEqual(stretchesFor({ kind: 'verse', n: 1 }, LONG, [V1[0], [''], V1[1]]), [{ at: 0, count: 1 }]);
  assert.deepEqual(stretchesFor({ kind: 'verse', n: 1 }, LONG, [V1[0], ['Etwas anderes'], V1[1]]), [{ at: 0, count: 1 }]);
});

test('stretches: also with lost letters', () => {
  const slides = [V1[0], ['K\uFFFDnig, dir geh\uFFFDrt mein Leben']];
  assert.deepEqual(stretchesFor({ kind: 'verse', n: 2 }, LONG, slides), [{ at: 0, count: 2 }]);
});

test('an intro finds its empty slide though sections have several, if the show has all sections in order', () => {
  assert.deepEqual(slidesFor({ kind: 'intro' }, LONG, [[], ...V1, ...C, ...V2]), [0]);
  assert.deepEqual(slidesFor({ kind: 'intro' }, LONG, [[], ...V1, ...C, ...V2, ['mehr']]), []);
  assert.deepEqual(slidesFor({ kind: 'intro' }, LONG, [[], ...V1, ...V2, ...C]), []);
});

test('a block without a heading goes on with the section above', () => {
  const sheet = parseChordPro('Chorus\nDarum rufen wir laut\n\nKönig der Könige\n\nVerse\nAlles will ich').sections;
  assert.equal(sheet.length, 3);
  const slides = [['Darum rufen wir laut'], ['König der Könige'], ['Alles will ich']];
  assert.deepEqual(stretchesFor({ kind: 'chorus' }, sheet, slides), [{ at: 0, count: 2 }]);
  // a sheet without headings: each block for itself
  const plain = parseChordPro('Darum rufen wir laut\n\nKönig der Könige').sections;
  assert.equal(sharedSections(plain, slides), 2);
});

test('stretches: wherever the lines are broken', () => {
  const all = V1.flat().join(' ').split(' ');
  // every division of the words into rows of n, and of those into slides of two rows
  for (let n = 1; n <= all.length; n++) {
    const rows = Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, (i + 1) * n).join(' '));
    // the first slide needs some words to be found
    const first = rows.splice(0, Math.max(2, Math.ceil(6 / n)));
    const further = Array.from({ length: Math.ceil(rows.length / 2) }, (_, i) => rows.slice(i * 2, i * 2 + 2));
    const slides = [first, ...further];
    const found = findSlides({ kind: 'verse', n: 1 }, LONG, [...slides, ...C]);
    assert.deepEqual(found, [{ slides: [...slides.keys()], letters: slides.map((s) => lettersOf(s.join('')).plain.length) }], `rows of ${n}`);
  }
});

test('shows of any kind are found: today\'s import, that of version 1.0, and one with marks made by hand', () => {
  for (const [text, earlier] of [[REPEATS, EARLIER.REPEATS], [NOTES, EARLIER.NOTES]] as const) {
    const { sections } = parseChordPro(text);
    const today = showTextOf('Lied', text);
    const byHand = sections.map(({ lines }) => lines.flatMap((line) => (
      line.type === 'lyrics' ? [line.segments.map((s) => `${s.chord?.match(/[:|]+/)?.[0] ?? ''}${s.text}`).join('')] : []
    )));
    for (const show of [today?.sections ?? [], earlier, byHand.map((slide) => [slide])]) {
      const slides = show.flat();
      let at = 0;
      // each section starts where the show has it, also an interlude with nothing but a note
      for (const [i, own] of show.entries()) {
        const { kind = 'verse', numbers = [] } = nameOfSection(sections[i]) ?? {};
        const [found] = findSlides({ kind, n: numbers[0] }, sections, slides);
        assert.deepEqual([found?.slides[0], found?.slides.length], [at, own.length], sections[i].label);
        at += own.length;
      }
      assert.equal(sharedSections(sections, slides), sections.filter(({ label }) => !/spiel|Outro/.test(label)).length);
    }
  }
});

test('a note for the band is no reason to show a verse that starts with it', () => {
  const sheet = parseChordPro('Vers 1\nHier sind wir\n\nZwischenspiel\n[G](wir) [D]\n\nVers 2\nWir ziehen los').sections;
  assert.deepEqual(slidesFor({ kind: 'interlude' }, sheet, [['Hier sind wir'], ['Wir ziehen los']]), []);
  assert.deepEqual(slidesFor({ kind: 'interlude' }, sheet, [['Hier sind wir'], ['(wir)'], ['Wir ziehen los']]), [1]);
});
