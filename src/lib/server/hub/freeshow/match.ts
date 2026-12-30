// Finds the slides of a FreeShow show that stand for a section of the click track. Pure functions. The names of the
// slides tell little (often all are "Verse"), so the way goes over the chord sheet: the section there (matchSection),
// then the slide with the same words.

import type { CueSection } from '@/lib/pageCue';
import type { SongSection } from '@/lib/chordpro/parse';
import { matchSection } from '@/lib/chordpro/sectionNames';
import { goesOn, wholeSection, wordsIn } from './sections';
import type { Slide } from './show';
import { commonStart, formFor, lettersOf, type Letters } from './text';

/** So many letters must be the same, unless the section has fewer: "Oh" at the start is not enough. */
const MIN_LETTERS = 8;

interface Words { all: Letters; firstLine: Letters }

/** Slides that follow each other in a show, from `at` on, and are one section; `letters`: how many each of them has. */
export interface Stretch { at: number; letters: readonly number[] }

/** What is sung in a section; null for an intro or the like. */
function wordsOf(sheet: readonly SongSection[], at: number): Words | null {
  const lines = wholeSection(sheet, at).flatMap((s) => s.lines).flatMap((line) => wordsIn(line) ?? []);
  const firstLine = lines.map(lettersOf).find((l) => l.plain);
  return firstLine ? { all: lettersOf(lines.join(' ')), firstLine } : null;
}

const hasWords = (slide: Slide) => lettersOf(slide.join(' ')).plain !== '';

/** Where the last of `lines` ends in `text` if all are there after `from`, one after the other; else null. */
function follow(text: string, from: number, lines: readonly string[]): number | null {
  let end = from;
  for (const line of lines) {
    const start = text.indexOf(line, end);
    if (start < 0) return null;
    end = start + line.length;
  }
  return end;
}

/**
 * The slides from `at` on that are the section: how many letters each has, and how many of them are the section's. The
 * first one is; a further one is when all its lines are in the section, after those of the slides before it. The lines
 * may be broken anywhere.
 */
function stretchFrom({ all }: Words, slides: readonly Slide[], at: number, line: number) {
  const form = slides.some((slide) => slide.some((l) => l.includes('\ufffd'))) ? 'bare' : formFor(all, all);
  const linesOf = (slide: Slide) => slide.map((l) => lettersOf(l)[form]).filter(Boolean);
  const first = linesOf(slides[at].slice(line));
  const letters = [first.join('').length];
  let end = follow(all[form], 0, first);
  if (end === null) return { letters, length: 0 };
  while (end !== null) {
    const lines = linesOf(slides[at + letters.length] ?? []);
    end = lines.length ? follow(all[form], end, lines) : null;
    if (end !== null) letters.push(lines.join('').length);
  }
  return { letters, length: letters.reduce((a, b) => a + b) };
}

/** How well slides fit: letters in common, line of the first slide where they start, nothing else follows on it. */
interface Fit { length: number; line: number; whole: boolean; letters: number[] }

const compare = (a: Fit, b: Fit) => a.length - b.length || b.line - a.line || Number(a.whole) - Number(b.whole);

function fitOf(words: Words, slides: readonly Slide[], at: number): Fit | null {
  const { all, firstLine } = words;
  const slide = slides[at];
  let best: Fit | null = null;
  for (let line = 0; line < slide.length; line++) {
    const rest = lettersOf(slide.slice(line).join(' '));
    const form = formFor(all, rest);
    const length = commonStart(all[form], rest[form]);
    const whole = length === rest[form].length;
    const enough = Math.min(all[form].length, Math.max(MIN_LETTERS, firstLine[form].length));
    // FreeShow may have broken the first line in two
    if (!length || (length < enough && !(line === 0 && whole && length >= MIN_LETTERS))) continue;
    const stretch = stretchFrom(words, slides, at, line);
    const fit = { length: Math.max(length, stretch.length), line, whole, letters: stretch.letters };
    if (!best || compare(fit, best) > 0) best = fit;
  }
  return best;
}

/** The slides that start with the section's words. Verses may begin alike: those with the most in common count. */
function slidesWith(words: Words, slides: readonly Slide[]): Stretch[] {
  const fits = slides.flatMap((_, at) => {
    const fit = fitOf(words, slides, at);
    return fit ? [{ at, fit }] : [];
  });
  const found: Stretch[] = [];
  for (const { at, fit } of fits.filter(({ fit: f }) => fits.every((other) => compare(f, other.fit) >= 0))) {
    const last = found.at(-1);
    // a section that repeats itself: this is the middle of the one before
    if (!last || at >= last.at + last.letters.length) found.push({ at, letters: fit.letters });
  }
  return found;
}

/**
 * The slides that are empty because their section has no words, by section: only if the show has the slides of each
 * section of the sheet, in its order, and nothing else; the places say nothing otherwise.
 */
function emptySlides(sheet: readonly SongSection[], slides: readonly Slide[]): Map<number, number> {
  const empty = new Map<number, number>();
  let chorus: Words | null = null;
  let at = 0;
  for (const [i, section] of sheet.entries()) {
    if (goesOn(sheet, i)) continue;
    const words: Words | null = section.recall ? chorus : wordsOf(sheet, i);
    if (section.kind === 'chorus') chorus = words;
    if (at >= slides.length) return new Map();
    const fit = words && fitOf(words, slides, at);
    if (words ? fit?.line !== 0 : hasWords(slides[at])) return new Map();
    if (!words) empty.set(i, at);
    at += fit?.letters.length ?? 1;
  }
  return at === slides.length ? empty : new Map();
}

/** The slides, in order, that a section of the click can mean; none if the show does not have it. */
export function slidesFor(cue: CueSection, sheet: readonly SongSection[], slides: readonly Slide[]): Stretch[] {
  const wanted = matchSection(cue, sheet);
  const byWords = wanted.flatMap((at) => {
    const words = wordsOf(sheet, at);
    return words ? slidesWith(words, slides) : [];
  });
  if (byWords.length) return [...new Map(byWords.map((s) => [s.at, s])).values()].sort((a, b) => a.at - b.at);
  // Without words by its place, e.g. an instrumental. A section whose words are on no slide has none: the show has
  // other parts, or in another order.
  const empty = emptySlides(sheet, slides);
  const sameNumber = sheet.length === slides.length;
  return wanted.flatMap((i) => {
    const at = empty.get(i) ?? (sameNumber && !wordsOf(sheet, i) && !hasWords(slides[i]) ? i : null);
    return at === null ? [] : [{ at, letters: [0] }];
  });
}

/** Of several slides the next one after the slide on the screen, else the first. */
export const pickSlide = (found: readonly number[], shown: number | null): number | null =>
  found.find((at) => shown !== null && at > shown) ?? found[0] ?? null;

/** How many sections of the sheet the show has the words of; 0: another song of the same name. */
export const sharedSections = (sheet: readonly SongSection[], slides: readonly Slide[]): number =>
  sheet.filter((_, at) => {
    const words = goesOn(sheet, at) ? null : wordsOf(sheet, at);
    return words && slidesWith(words, slides).length;
  }).length;
