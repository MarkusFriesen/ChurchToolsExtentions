import assert from 'node:assert/strict';
import { test } from 'node:test';
import { breakLine, MAX_LETTERS } from '@/lib/server/hub/freeshow/breakLine';
import { splitSlides } from '@/lib/server/hub/freeshow/splitSlides';

test('lines: a short one stays, a long one is broken near the middle', () => {
  assert.deepEqual(breakLine('Jeder wird sich vor ihm beugen'), ['Jeder wird sich vor ihm beugen']);
  assert.deepEqual(
    breakLine('Und jeder wird sich beugen vor dem Löwen und dem Lamm'),
    ['Und jeder wird sich beugen', 'vor dem Löwen und dem Lamm'],
  );
});

test('lines: rather after a comma or the like, if it is not far from the middle', () => {
  assert.deepEqual(
    breakLine('Ich lieb dich Herr, nie verlässt mich deine Gnade'),
    ['Ich lieb dich Herr,', 'nie verlässt mich deine Gnade'],
  );
  assert.deepEqual(breakLine('Oh, du bist mein Herr und mein Gott'), ['Oh, du bist mein', 'Herr und mein Gott']);
});

test('lines: three rows if two are too long; nothing gets lost, whatever the line is', () => {
  const long = 'Kommt öffnet ihm das Tor und bahnt den Weg dem Herrn der Herrn';
  assert.equal(breakLine(long).length, 3);
  for (const line of [long, long.repeat(8), `${long} ${'a'.repeat(50)} b`, 'a'.repeat(50)]) {
    const rows = breakLine(line);
    assert.equal(rows.join(' '), line);
    assert.ok(rows.every((row) => row.length <= MAX_LETTERS || !row.includes(' ')));
  }
});

test('lines: what must not be alone is not', () => {
  const line = 'Halleluja, wir singen dem Herrn, x2';
  assert.ok(breakLine(line, (row) => row !== 'x2').every((row) => row !== 'x2'));
});

/** Rows per slide, for blocks of lines that have so many rows. */
const sizes = (...blocks: number[][]) =>
  splitSlides(blocks.map((block) => block.map((n) => Array<string>(n).fill('Zeile')))).map((slide) => slide.length);
const single = (n: number) => Array<number>(n).fill(1);

test('slides: at most four rows, as equal as possible', () => {
  const expected = [[1], [2], [3], [4], [3, 2], [3, 3], [4, 3], [4, 4], [3, 3, 3], [4, 3, 3]];
  assert.deepEqual(expected.map((_, i) => sizes(single(i + 1))), expected);
  assert.deepEqual(splitSlides([]), [[]]);
});

test('slides: the rows of a line stay together', () => {
  assert.deepEqual(sizes([2, 2, 2]), [4, 2]);
  assert.deepEqual(sizes([1, 2, 2, 1]), [3, 3]);
  assert.deepEqual(sizes([3, 2, 2]), [3, 4]);
  // but a line that fills more than a slide
  assert.deepEqual(sizes([5]), [3, 2]);
});

test('slides: divided at empty lines if they are as equal then', () => {
  assert.deepEqual(sizes([1, 1], [1, 1]), [4]);
  // 2 + 3 and not 3 + 2
  assert.deepEqual(sizes([1, 1], [1, 1, 1]), [2, 3]);
  // 3 + 3 and not 2 + 4
  assert.deepEqual(sizes([1, 1], [1, 1, 1, 1]), [3, 3]);
});

test('slides: of ways with the same rows the one with the most equal letters', () => {
  const [short, long] = ['kurz', 'eine viel längere Zeile'];
  assert.deepEqual(splitSlides([[[long], [short], [short], [short], [short]]]), [[long, short], [short, short, short]]);
});
