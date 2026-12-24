import type { ChordSegment } from "./parse";

/** A piece of a word with the chord above it. */
export interface Piece { chord: string | null; text: string }

/**
 * Groups the chord/text segments of a line into words, so a line only wraps between words (never inside a word
 * whose syllables carry different chords). A word ends after its trailing space.
 */
export function toWords(segments: ChordSegment[]): Piece[][] {
  const words: Piece[][] = [];
  let word: Piece[] = [];
  for (const seg of segments) {
    const tokens = seg.text === "" ? [""] : (seg.text.match(/\s+|\S+\s*/g) ?? [""]);
    tokens.forEach((token, i) => {
      word.push({ chord: i === 0 ? seg.chord : null, text: token });
      if (/\s$/.test(token)) {
        words.push(word);
        word = [];
      }
    });
  }
  if (word.length) words.push(word);
  return words;
}
