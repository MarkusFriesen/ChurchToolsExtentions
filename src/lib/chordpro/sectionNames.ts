// Finds the sections of a chord sheet that the click track names (page cues from ClickTrack, see
// src/hooks/live/useClickCues.ts): "Verse 2" there is "Strophe 2", "2. Strophe" or "V2" here. Pure functions, no DOM.

import type { CueKind, CueSection } from '@/lib/pageCue';
import type { SectionKind, SongSection } from './parse';

type SheetSection = Pick<SongSection, 'kind' | 'label' | 'recall'>;

/**
 * Headings by the kind they stand for, in small letters without accents, numbers and punctuation; the first match
 * counts. `short`: abbreviations, only when they are the whole heading. The same words as in ClickTrack
 * (src/lib/generate/lyrics.ts there), and some more.
 */
const HEADINGS: { kind: CueKind | null; words: RegExp; short?: RegExp }[] = [
  // sung between the parts the click knows: neither the chorus nor a part of its own there
  { kind: null, words: /\b(post ?(chorus|refrain)|nach ?refrain)\b/ },
  { kind: 'prechorus', words: /\b(pre ?(chorus(es)?|refrains?)|vor ?refrains?)\b/, short: /^(pre|pc)$/ },
  { kind: 'chorus', words: /\b(chorus(es)?|refrains?|kehrverse?|kehrreime?)\b/, short: /^(refr?|chor|c)$/ },
  { kind: 'bridge', words: /\b(bridges?|brucken?|mittelteile?)\b/, short: /^(br|b)$/ },
  { kind: 'verse', words: /\b(verses?|vers|strophen?)\b/, short: /^(str|v)$/ },
  { kind: 'interlude', words: /\b(interludes?|zwischenspiele?|turnaround)\b/ },
  { kind: 'instrumental', words: /\b(instrumentals?|solo)\b/, short: /^inst$/ },
  { kind: 'intro', words: /\b(intro|vorspiel|einleitung)\b/ },
  { kind: 'outro', words: /\b(outro|nachspiel)\b/ },
  { kind: 'ending', words: /\b(ending|schluss)\b/, short: /^(end|ende)$/ },
  { kind: 'tag', words: /\bcoda\b/, short: /^tag$/ },
];

/** What an explicit section without a telling heading is, e.g. {start_of_verse: Amazing grace}. */
const KIND_OF_SECTION: Partial<Record<SectionKind, CueKind>> = { verse: 'verse', chorus: 'chorus', bridge: 'bridge' };

/** Kinds that mean nearly the same: taken when the sheet has none of the kind itself. */
const SIBLING: Partial<Record<CueKind, CueKind>> = {
  instrumental: 'interlude', interlude: 'instrumental', outro: 'ending', ending: 'outro',
};

/** Parts that a chord sheet often leaves out; that they are missing is worth no notice (missingSections). */
const OFTEN_LEFT_OUT: ReadonlySet<CueKind> = new Set(
  ['intro', 'instrumental', 'interlude', 'tag', 'outro', 'ending'] satisfies CueKind[],
);

export interface SectionName {
  kind: CueKind;
  /** "Verse 2": [2], "Verse 1+2" and "1-2": both, "Verse": none. */
  numbers: number[];
  /** "Verse 1a": 0, "Verse 1b": 1. */
  part: number;
}

/**
 * The numbers of a heading, and the heading without them. "2x" and "x2" only say how often it is sung, and what is in
 * brackets is a remark ("Capo 3"), unless it is just a number.
 */
function readNumbers(label: string): { words: string; numbers: number[]; part: number } {
  const numbers: number[] = [];
  let part = 0;
  const rest = label
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[([](?!\s*\d+\s*[)\]])[^)\]]*[)\]]?/g, ' ')
    .replace(/\bx\s*\d+\b/g, ' ')
    .replace(/\d+\s*(x|mal)\b/g, ' ')
    .replace(/(\d+)(st|nd|rd|th|te|ter)\b/g, '$1 ')
    .replace(/(\d+)\s*[-–]\s*(\d+)/g, (_, from: string, to: string) => {
      for (let n = Number(from); n <= Number(to) && numbers.length < 20; n++) numbers.push(n);
      return ' ';
    })
    .replace(/(\d+)([a-z]?)(?![a-z\d])/g, (_, n: string, letter: string) => {
      numbers.push(Number(n));
      if (letter) part = letter.charCodeAt(0) - 97;
      return ' ';
    });
  return { words: rest.replace(/[^a-z]+/g, ' ').trim(), numbers, part };
}

/** What a section of the sheet is called in the click's terms; null: nothing the click could mean. */
export function nameOfSection({ kind, label, recall }: SheetSection): SectionName | null {
  if (recall) return null; // only a heading, the words are further up
  const { words, numbers, part } = readNumbers(label);
  const heading = HEADINGS.find((h) => h.words.test(words) || h.short?.test(words));
  if (heading) return heading.kind && { kind: heading.kind, numbers, part };
  const own = KIND_OF_SECTION[kind];
  return own ? { kind: own, numbers: [], part: 0 } : null;
}

/** A section of the sheet (its index) that the click can mean. */
interface Candidate { at: number; name: SectionName }

const namesOfSheets = new WeakMap<readonly SheetSection[], Candidate[]>();

/** What the click can mean of a sheet; read once, since a sheet does not change (a new text is a new array). */
function namesOf(sheet: readonly SheetSection[]): Candidate[] {
  const known = namesOfSheets.get(sheet);
  if (known) return known;
  const names = sheet.flatMap((s, at) => {
    const name = nameOfSection(s);
    return name ? [{ at, name }] : [];
  });
  namesOfSheets.set(sheet, names);
  return names;
}

/** Of "Verse 1a" and "Verse 1b" the first: that is where the verse starts. */
function firstParts(found: Candidate[]): Candidate[] {
  const first = Math.min(...found.map((c) => c.name.part));
  return found.filter((c) => c.name.part === first);
}

function pick({ kind, n }: CueSection, all: Candidate[]): Candidate[] {
  const plain = all.filter((c) => !c.name.numbers.length);
  if (n === undefined) {
    if (plain.length) return plain;
    const first = kind === 'verse' ? all.filter((c) => c.name.numbers.includes(1)) : [];
    return firstParts(first.length ? first : all);
  }
  const exact = all.filter((c) => c.name.numbers.includes(n));
  if (exact.length) return firstParts(exact);
  // another verse has other words, another chorus rarely does
  if (kind !== 'verse') return plain.length ? plain : all.length === 1 ? all : [];
  if (plain.length < all.length) return [];
  return all.length === 1 ? all : all.slice(n - 1, n); // verses without numbers: counted
}

/**
 * The sections of a sheet (their indexes) that a section of the click can mean; several when the sheet prints one more
 * than once, none when it is not there.
 */
export function matchSection(cue: CueSection, sheet: readonly SheetSection[]): number[] {
  const ofKind = (kind: CueKind | undefined) => namesOf(sheet).filter((c) => c.name.kind === kind);
  const own = ofKind(cue.kind);
  return pick(cue, own.length ? own : ofKind(SIBLING[cue.kind])).map((c) => c.at);
}

/**
 * Which sections of the click the sheet does not have: 'all' when none is there, else those one would expect in a sheet
 * (verses, choruses, pre-choruses, bridges). An intro, interlude or ending that is missing goes without saying then.
 */
export function missingSections(click: readonly CueSection[], sheet: readonly SheetSection[]): 'all' | CueSection[] {
  const distinct = [...new Map(click.map((s) => [`${s.kind}:${s.n ?? ''}`, s])).values()];
  const missing = distinct.filter((s) => !matchSection(s, sheet).length);
  if (distinct.length && missing.length === distinct.length) return 'all';
  return missing.filter((s) => !OFTEN_LEFT_OUT.has(s.kind));
}
