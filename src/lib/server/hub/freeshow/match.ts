// Finds the slides of a FreeShow show that stand for a section of the click track. Pure functions. The names of the
// slides tell little (often all are "Verse"), so the way goes over the chord sheet: the section there (matchSection),
// then the slide with the same words.

import type { CueSection } from '@/lib/pageCue';
import type { SongSection } from '@/lib/chordpro/parse';
import { matchSection } from '@/lib/chordpro/sectionNames';
import { pathsFor, type Stretch } from './path';
import { wholeSection, wordsIn } from './sections';
import type { Slide } from './show';
import { sungSections, writtenOut } from './sung';
import { commonStart, formFor, lettersOf, type Letters } from './text';

/** So many letters must be the same, unless the section has fewer: "Oh" at the start is not enough. */
const MIN_LETTERS = 8;

interface Words { all: Letters; firstLine: Letters }

function wordsOf(lines: readonly string[]): Words[] {
  const firstLine = lines.map(lettersOf).find((l) => l.plain);
  return firstLine ? [{ all: lettersOf(lines.join(' ')), firstLine }] : [];
}

/** All words of a section as they are in the sheet, with the notes for the band. */
const writtenIn = (sheet: readonly SongSection[], at: number): string[] =>
  wholeSection(sheet, at).flatMap((s) => s.lines).flatMap((line) => wordsIn(line) ?? []);

/**
 * What the slides of a section may have: what is sung, with its repeats, as the import writes it; or all that is in the
 * sheet, as others do. None for an intro or the like, whatever notes it has.
 */
function versionsOf(sheet: readonly SongSection[], at: number): Words[] {
  const sung = sungSections(sheet)[at];
  if (!sung?.lines.length) return [];
  return [...wordsOf(writtenOut(sung).flat().map(({ text }) => text)), ...wordsOf(writtenIn(sheet, at))];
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

function fitOf(versions: readonly Words[], slides: readonly Slide[], at: number): Fit | null {
  const fits = versions.flatMap((words) => fitOfWords(words, slides, at) ?? []);
  return fits.length ? fits.reduce((a, b) => (compare(b, a) > 0 ? b : a)) : null;
}

function fitOfWords(words: Words, slides: readonly Slide[], at: number): Fit | null {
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
function slidesWith(words: readonly Words[], slides: readonly Slide[]): Stretch[] {
  const fits = slides.flatMap((_, at) => {
    const fit = fitOf(words, slides, at);
    return fit ? [{ at, fit }] : [];
  });
  const found: Stretch[] = [];
  const best = fits.filter(({ fit }) => fits.every((other) => compare(fit, other.fit) >= 0));
  for (const { at, fit: { letters } } of best) {
    // a section that repeats itself: this is the middle of the one before
    if (!found.at(-1)?.slides.includes(at)) found.push({ slides: letters.map((_, i) => at + i), letters });
  }
  return found;
}

/**
 * The slides that are empty because their section has no words, by section: only if the show has the slides of each
 * section of the sheet, in its order, and nothing else; the places say nothing otherwise.
 */
function emptySlides(sheet: readonly SongSection[], slides: readonly Slide[]): Map<number, number> {
  const empty = new Map<number, number>();
  let at = 0;
  for (const [i, sung] of sungSections(sheet).entries()) {
    if (!sung) continue;
    if (at >= slides.length) return new Map();
    const words = versionsOf(sheet, i);
    const fit = fitOf(words, slides, at);
    if (!words.length ? !isNoteOf(sheet, i, slides[at]) : fit?.line !== 0) {
      // of a section with only a heading an earlier import made an empty slide
      if (!sung.again || hasWords(slides[at])) return new Map();
    }
    if (!words.length) empty.set(i, at);
    at += fit?.letters.length ?? 1;
  }
  return at === slides.length ? empty : new Map();
}

/** Whether a slide is that of a section without words: empty, or with its notes for the band. */
function isNoteOf(sheet: readonly SongSection[], at: number, slide: Slide): boolean {
  return !hasWords(slide) || lettersOf(slide.join(' ')).plain === lettersOf(writtenIn(sheet, at).join(' ')).plain;
}

/** In their order; of those that start with the same slide the longest one. */
function inOrder(found: readonly Stretch[]): Stretch[] {
  const longest = new Map<number, Stretch>();
  for (const stretch of found) {
    const [first] = stretch.slides;
    if (stretch.slides.length > (longest.get(first)?.slides.length ?? 0)) longest.set(first, stretch);
  }
  return [...longest.values()].sort((a, b) => a.slides[0] - b.slides[0]);
}

/**
 * The slides, in order, that a section of the click can mean, if all of it is sung; none if the show does not have it.
 */
export function slidesFor(cue: CueSection, sheet: readonly SongSection[], slides: readonly Slide[]): Stretch[] {
  const wanted = matchSection(cue, sheet);
  const byWords = wanted.flatMap((at) => slidesWith(versionsOf(sheet, at), slides));
  if (byWords.length) return inOrder(byWords);
  // Without words by its place, e.g. an instrumental. A section whose words are on no slide has none: the show has
  // other parts, or in another order.
  const empty = emptySlides(sheet, slides);
  const sameNumber = sheet.length === slides.length;
  return wanted.flatMap((i) => {
    const isPlace = sameNumber && !versionsOf(sheet, i).length && isNoteOf(sheet, i, slides[i]);
    const at = empty.get(i) ?? (isPlace ? i : null);
    return at === null ? [] : [{ slides: [at], letters: [0] }];
  });
}

/** The ways of a section through the slides, and what says so. */
export interface Found { by: 'words' | 'length' | 'sheet'; paths: readonly Stretch[] }

/**
 * The ways through the slides that a section of the click can mean, each for what is sung in it: as its own words in
 * the click track say (`own`), else as its length says (`read`, see readings.ts), else all of it.
 */
export function findPaths(
  cue: CueSection, own: string | null, read: readonly string[], sheet: readonly SongSection[], slides: readonly Slide[],
): Found {
  const byWords = own && lettersOf(own).plain.length >= MIN_LETTERS ? pathsFor(own, slides) : [];
  if (byWords.length) return { by: 'words', paths: byWords };
  const byLength = read.flatMap((text) => pathsFor(text, slides));
  if (byLength.length) return { by: 'length', paths: inOrder(byLength) };
  return { by: 'sheet', paths: slidesFor(cue, sheet, slides) };
}

/** Of several slides the next one after the slide on the screen, else the first. */
export const pickSlide = (found: readonly number[], shown: number | null): number | null =>
  found.find((at) => shown !== null && at > shown) ?? found[0] ?? null;

/** How many sections of the sheet the show has the words of; 0: another song of the same name. */
export const sharedSections = (sheet: readonly SongSection[], slides: readonly Slide[]): number =>
  sungSections(sheet).filter((sung, at) => sung && !sung.again && slidesWith(versionsOf(sheet, at), slides).length)
    .length;
