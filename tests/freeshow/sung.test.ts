import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChordPro } from '@/lib/chordpro/parse';
import { sungSections, writtenOut } from '@/lib/server/hub/freeshow/sung';
import { NOTES } from './songs';

/** The parts of each section in the order in which they are sung, each as its lines. */
const partsOf = (sheet: string) =>
  sungSections(parseChordPro(sheet).sections).map((sung) => sung && writtenOut(sung)
    .map((lines) => lines.map(({ text }) => text).join('/')));
/** The same for a sheet of one verse. */
const verse = (text: string) => partsOf(`{start_of_verse}\n${text}\n{end_of_verse}`)[0];

test('repeats: the part between the marks comes twice, however they are written', () => {
  const twice = ['a/b', 'a/b', 'c'];
  assert.deepEqual(verse('|: a\nb :|\nc'), twice);
  assert.deepEqual(verse('||: a\nb :||\nc'), twice);
  assert.deepEqual(verse('[||:] [G]a\n[D]b [:||]\nc'), twice);
  assert.deepEqual(verse('[||:]\na\nb\n[:||]\nc'), twice);
  assert.deepEqual(verse('|: a\nb :| c'), twice);
  assert.deepEqual(verse('|: a\n\nb :|\n\nc'), twice);
  // no start: from the start of the section, or from the last repeat on
  assert.deepEqual(verse('a\nb :|\nc'), twice);
  assert.deepEqual(verse('|: a :|: b :|\nc'), ['a', 'a', 'b', 'b', 'c']);
  assert.deepEqual(verse('a\n|: b :|'), ['a', 'b', 'b']);
});

test('repeats: by a number or a word', () => {
  assert.deepEqual(verse('|: a :| (3x)\nb'), ['a', 'a', 'a', 'b']);
  assert.deepEqual(verse('|: a :|| x3\nb'), ['a', 'a', 'a', 'b']);
  assert.deepEqual(verse('|: a\nb (3x) :|'), ['a/b', 'a/b', 'a/b']);
  // behind a line it means that one, below a block of lines all of them
  assert.deepEqual(verse('a\nb (2x)\nc'), ['a', 'b', 'b', 'c']);
  assert.deepEqual(verse('a\nb: x2'), ['a', 'b', 'b']);
  assert.deepEqual(verse('a\nb [2x]'), ['a', 'b', 'b']);
  assert.deepEqual(verse('a\n\nb\nc\n(WIEDERHOLEN)\n\nd'), ['a', 'b/c', 'b/c', 'd']);
  for (const word of ['(wdh.)', '(Repeat)', '(2x)', 'x2', '2x', '(2 mal)', '{comment: (Wdh.)}', '{comment: 2x}']) {
    assert.deepEqual(verse(`a\nb\n${word}`), ['a/b', 'a/b'], word);
  }
  assert.deepEqual(partsOf('Chorus 2x\na\nb'), [['a/b', 'a/b']]);
  assert.deepEqual(verse('|: a (2x)\nb :|'), ['a', 'a', 'b', 'a', 'a', 'b']);
});

test('repeats: one within another', () => {
  assert.deepEqual(verse('|: a\n|: b :|\nc :|\nd'), ['a', 'b', 'b', 'c', 'a', 'b', 'b', 'c', 'd']);
  assert.deepEqual(verse('|: a\n|: b :|\nc'), ['a', 'b', 'b', 'c']);
});

test('repeats: a note about another part, or about one time only, repeats nothing', () => {
  for (const note of ['(Chorus wdh.)', '(Repeat Chorus)', '(zum Chorus 2x)', '(Zu Chorus 1a, 2x)', '(z. Ch. 2x)',
    '(3x beim letzten Mal)', '(Wiederholung nach Vers 2)', '(WIEDERHOLEN beim 2.x)']) {
    assert.deepEqual(verse(`a\nb\n${note}`), ['a/b'], note);
  }
  assert.deepEqual(verse('a\nb\n(zweimal)'), ['a/b', 'a/b']);
});

test('repeats: marks that make no sense are left out, and nothing else', () => {
  assert.deepEqual(verse('|: a\nb'), ['a/b']);
  assert.deepEqual(verse(':| a'), ['a']);
  assert.deepEqual(verse('(2x)\na'), ['a']);
  assert.deepEqual(verse('a (1x)\nb (20x)'), ['a/b']);
  // over two sections
  assert.deepEqual(partsOf('Vers 1\n|: a\n\nRefrain\nb :|\n\nVers 2\nc :|'), [['a'], ['b'], ['c', 'c']]);
});

test('endings: the first one, then the same again with the second one', () => {
  const both = ['a', 'b', 'a', 'c'];
  assert.deepEqual(verse('|: a\n(1.) b :|\n(2.) c'), both);
  assert.deepEqual(verse('|: a\n{comment: (1.)}\nb :|\n{comment: (2.)}\nc'), both);
  assert.deepEqual(verse('a\n(1.) b\n(2.) c'), both);
  assert.deepEqual(verse('a\nb (1.)\nc (2.)'), both);
  assert.deepEqual(verse('a\nb\n{comment: (1.)}\nc\n{comment: (2.) (z. Tag)}'), both);
  assert.deepEqual(verse('|: a\n[1.]b :|\n[2.]c'), both);
  assert.deepEqual(verse('|: a\n(1st Ending) b :|\n(2nd Ending) c'), both);
  // with other chords only
  assert.deepEqual(verse('a\nb [G]c\n{comment: (1.)}\nb [Em]c\n{comment: (2.)}'), ['a/b c']);
  assert.deepEqual(verse('(1.) a\nb'), ['a/b']);
});

test('notes for the band are left out', () => {
  assert.deepEqual(partsOf(NOTES), [
    ['Grün ist der Garten im Sommerwind/Rot sind die Rosen am Tor'],
    [],
    ['Regen fällt auf die Blätter/Tropft in das trockene Land (Halleluja)'],
    [],
    ['Komm mit mir in das Tal hinunter', 'Komm mit mir in das Tal hinunter', 'Bis zum Fluss'],
    [],
  ]);
  const left = (line: string, next = '') => partsOf(`Vers 1\nOben im Tal\n${line}${next && `\n\nVers 2\n${next}`}`)[0];
  const only = ['Oben im Tal'];
  for (const note of ['([G]Tal.)', '(im Tal)', '(-al)', '(Zum Chorus)', '(1.)', '(2.) (z. Tag)', '(a cappella)',
    '...im [G]Tal', '(letztes Mal)']) {
    assert.deepEqual(left(note), only, note);
  }
  for (const start of ['(Unten)', '(Unten am ...)']) assert.deepEqual(left(start, 'Unten am Fluss'), only, start);
  assert.deepEqual(partsOf('Vers 1\nOben im Tal [G](Tal.) [C]')[0], only);
  assert.deepEqual(partsOf('Vers 1\n|: Oben im Tal (Oben) :|\nund mehr')[0], [...only, ...only, 'und mehr']);
  assert.deepEqual(partsOf('Tonart - E | Tempo - 92\n\nVers 1\nOben'), [[], ['Oben']]);
});

test('notes with brackets in them, and over two lines', () => {
  assert.deepEqual(verse('a\n(Zu Refrain 1a (2x))\nb'), ['a/b']);
  assert.deepEqual(verse('a\n(Halleluja (2x))\nb'), ['a', '(Halleluja)', '(Halleluja)', 'b']);
  assert.deepEqual(verse('a\nb\n(Zu Refrain 1,\na cappella)'), ['a/b']);
  assert.deepEqual(verse('a (Zu Refrain 1,\na cappella) b'), ['a/b']);
  assert.deepEqual(partsOf('Vers 1\nOben im Tal\n\nOutro\n[G](im\n[D]Tal) [G]'), [['Oben im Tal'], []]);
  assert.deepEqual(verse('a\n(Halleluja, singt,\nimmerzu)\nb'), ['a/(Halleluja, singt,/immerzu)/b']);
});

test('echoes are sung', () => {
  for (const line of ['Du bist gut (du bist gut)', 'Ehre (Ehre) sei dir', 'Halleluja (Halleluja)', '(Oh, oh)',
    'Preist ihn (alle Länder)']) {
    assert.deepEqual(verse(line), [line]);
  }
  assert.deepEqual(verse('Singt Halleluja\n(Halleluja)'), ['Singt Halleluja/(Halleluja)']);
  assert.deepEqual(verse('Wir kommen\n(Wir kommen)'), ['Wir kommen/(Wir kommen)']);
});

test('a heading without words means the section further up', () => {
  const sheet = 'Vers 1\n|: a :|\nb\n\nRefrain\nc\n\nVers 2\nd\n\n{comment: Refrain}\n\n{comment: Vers 1a}\n{comment: Tag}\n';
  assert.deepEqual(partsOf(sheet), [['a', 'a', 'b'], ['c'], ['d'], ['c'], ['a'], []]);
  assert.deepEqual(partsOf('Vers 1\na\n\nRefrain\n[G] [D]'), [['a'], []]);
  // as often as this heading says
  for (const again of ['Refrain 2x', '{chorus: Refrain 2x}']) {
    assert.deepEqual(partsOf(`Refrain\nc\n\nVers 1\nd\n\n${again}`), [['c'], ['d'], ['c', 'c']], again);
  }
  assert.deepEqual(partsOf('Vers 1\n|: a :|\nb\n\nRefrain\nc\n\nVers 1a 2x').at(-1), ['a', 'a']);
});
