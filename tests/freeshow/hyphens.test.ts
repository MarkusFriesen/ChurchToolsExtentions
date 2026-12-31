import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHORD, joinWords } from '@/lib/server/hub/freeshow/hyphens';

test('hyphens: a word that is divided is whole again, however the gaps are', () => {
  assert.equal(joinWords('Die Son - nen- schein -tage im Gar-ten'), 'Die Sonnenscheintage im Garten');
  assert.equal(joinWords('un - ser Wol - ken - him - mel, über - all'), 'unser Wolkenhimmel, überall');
  assert.equal(joinWords('uns - re Kin - der wer - den müde'), 'unsre Kinder werden müde');
  for (const word of ['Hal - le - lu - ja', 'Halle-lu-ja', 'Hallelu - ja']) assert.equal(joinWords(word), 'Halleluja');
  // a syllable that is a word as well
  assert.equal(joinWords('Re - gen - schirm, Früh - ling, et - was'), 'Regenschirm, Frühling, etwas');
});

test('hyphens: where two words meet it stays', () => {
  for (const text of [
    'Berg- und Talfahrt', 'Sag-ich', 'Geht-und schaut', 'er nickt - ja', 'gib uns - den Kindern', 'Was-sonst',
    'Regen - unaufhörlich', 'Oh - oh - oh', 'la-la-la', 'never-ending', 'Nord-Süd', 'Wald – und Wiese', 'кто-то',
    'am Ende -', '- am Anfang',
  ]) assert.equal(joinWords(text), text);
});

test('hyphens: at a chord it always divides a word, but for two that are whole', () => {
  const read = (line: string) => joinWords(line.replace(/\[[^\]]*\]/g, CHORD));
  assert.equal(read('Freu - [G]de, Ge- [D] sund[A]heit, Fre-[C]und'), 'Freude, Gesundheit, Freund');
  assert.equal(read('un - [G]ver-gess[D]lich, ве-[C]чер'), 'unvergesslich, вечер');
  assert.equal(read('gib [G]uns [D]- den Kindern, uns-[G]re'), 'gib uns - den Kindern, unsre');
  assert.equal(read('[G]Berg [D]- [G]Tal, das[D] -[A]'), 'Berg - Tal, das -');
});
