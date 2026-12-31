// What the congregation sings by a chord sheet, section by section: its lines without chords, repeat marks and notes
// for the band, and which of them are repeated. The import (showText.ts) and the click (match.ts) both go by it. Pure
// functions.

import type { ChordSegment, SongLine, SongSection } from '@/lib/chordpro/parse';
import { matchSection, nameOfSection } from '@/lib/chordpro/sectionNames';
import { BARE_COUNT, isForBand, isInstruction, isQuote, isRest, timesHere, timesIn } from './notes';
import { endingRepeat, piecesOf, type Ending, type Repeat } from './repeats';
import { goesOn, wholeSection } from './sections';
import { lettersOf } from './text';

/** `first`: the sheet has an empty line above it. */
export interface SungLine { text: string; first: boolean }

/** `again`: the sheet has only a heading here, and the words further up. */
export interface Sung { lines: SungLine[]; repeats: Repeat[]; again?: true }

// These stand for something else while a line is read: a chord, the marks, and two with a number after them.
const [CHORD, OPEN, CLOSE, TIMES, ENDING] = ['\0', '\x01', '\x02', '\x03', '\x04'];
const MARKS = /([\x01\x02]|[\x03\x04]\d)/;

/** Repeat marks as they are written: "|:", ":||", ":|:" and the like. */
const SIGN = /:?[|‖]{1,2}:|:[|‖]{1,2}|[𝄆𝄇]/gu;
const withMarks = (text: string) => text.replace(SIGN, (sign) => (
  (/^[:𝄇]/u.test(sign) ? CLOSE : '') + (/[:𝄆]$/u.test(sign) ? OPEN : '')
));

/** "1." or "1st ending". */
const ENDING_NOTE = /^\s*([1-9])(?:\.|(?:st|nd|rd)\s+(?:time|ending))\s*$/i;

/** Whether a text has a repeat mark. */
export const hasMarks = (text: string): boolean => text.search(SIGN) >= 0;

/** A mark can be written like a chord, "[||:]", "[2x]" or "[1.]". */
function noteIn(chord: string): string {
  if (chord.match(SIGN)) return chord;
  if (ENDING_NOTE.test(chord)) return `(${chord})`;
  return isInstruction(chord) && timesIn(chord) > 1 ? `(${chord})` : '';
}

/**
 * The text of a line without its chords. A word that is only divided for a chord is whole again: "Herrlich - [B]keit".
 * Other hyphens and dashes stay.
 */
export const textOf = (segments: readonly ChordSegment[], noteOf: (chord: string) => string = () => ''): string =>
  segments
    .map(({ chord, text }) => (chord === null ? '' : CHORD + noteOf(chord)) + text)
    .join('')
    .replace(/(?<=\p{L})[\s\0]*-[\s\0]*(?=\p{Ll})/gu, (hyphen) => (hyphen.includes(CHORD) ? '' : hyphen))
    .replaceAll(CHORD, '');

/** They may have others in them: "(Zu Refrain 1a (2x))". */
const BRACKETS = /\(((?:[^()]|\([^()]*\))*)\)/g;
const INNER_BRACKETS = /\(([^()]*)\)/g;
/** Not sung: an address, which FreeShow would not take for words either, and "Tonart - G | Tempo - 90". */
const NOT_SUNG = /^(?:https?:\/\/\S+$|(?:tonart|taktart|tempo|key|capo|bpm)\s*[-–:=])/i;

const letters = (text: string) => lettersOf(text).plain;
/** The letters that stand in no brackets. */
const outside = (text: string) => letters(text.replace(BRACKETS, ' '));

/** A line with its marks; of a comment, which is never shown, only its notes. */
function read(line: SongLine): string {
  if (line.type === 'lyrics') {
    return withMarks(textOf(line.segments, noteIn)).replace(BARE_COUNT, ' ($1) ');
  }
  if (line.type !== 'comment') return '';
  const notes = isInstruction(line.text) ? [line.text] : [...line.text.matchAll(BRACKETS)].map(([, note]) => note);
  return notes.filter(isInstruction).map((note) => `(${note})`).join(' ');
}

/** What stays of a note: the marks in it, and what it says about repeats. */
function marksFor(note: string): string {
  const ending = ENDING_NOTE.exec(note);
  if (ending) return ENDING + ending[1];
  const times = timesHere(note);
  return note.replace(/[^\x01\x02]/g, '') + (times > 1 ? TIMES + times : '');
}

/** A bracket that is sung, with what a note in it says behind it: "(Halleluja (2x))". */
function withoutInner(words: string): string {
  const notes = [...words.matchAll(INNER_BRACKETS)].filter(([, note]) => isInstruction(note));
  const sung = notes.reduce((rest, [bracket]) => rest.replace(bracket, ''), words);
  return `(${notes.length ? sung.trim() : sung})${notes.map(([, note]) => marksFor(note)).join('')}`;
}

/** "Chorus 2x": all of it, if the sheet has no other repeats there. "Chorus (wdh.)" only says that it comes again. */
function withCount(sung: Sung, label: string): Sung {
  const times = /[x×]|mal/i.test(label) ? timesIn(label) : 1;
  const { lines, repeats } = sung;
  if (times === 1 || !lines.length || repeats.length) return sung;
  return { lines, repeats: [{ from: 0, to: lines.length, times }] };
}

/**
 * What is around a section: the letters of all that is sung before it, those with which the next one starts, and
 * whether a repeat has started further up that goes over several sections.
 */
interface Around { before: string; next: string[]; open: boolean }

/** `open`: a repeat that has started here, or further up, goes on. */
function readSection(sections: readonly SongSection[], around: Around): { sung: Sung; open: boolean } {
  const lines: SungLine[] = [];
  const repeats: Repeat[] = [];
  const endings: Ending[] = [];
  const forBand = isForBand(sections[0]);
  const all = sections.flatMap((section) => [...section.lines.map(read), '']);
  /** The letters of all that is sung so far, but echoes. */
  let sung = around.before;
  /** Where repeats have started that are not closed yet, the inner ones last; where the last block of lines has. */
  const open: number[] = [];
  let openAbove = around.open;
  /** "2x" in front of the mark that ends the repeat. */
  let counted = 2;
  let block = 0;
  let gap = true;

  const withoutNotes = (line: string, at: number) => line.replace(BRACKETS, (bracket, note: string, from: number) => {
    const rest = line.slice(from + bracket.length);
    const last = !outside(rest) && !all.slice(at + 1).some(outside);
    // the end of a repeated part may quote its start
    const [here, ...further] = line.slice(0, from).split(OPEN).reverse();
    const above = further.length ? [] : lines.slice(open.at(-1) ?? 0).map(({ text }) => text);
    const repeated = [...above, here].join(' ');
    const quotes = isQuote(note, {
      before: sung + outside(line.slice(0, from)),
      line: letters(lines.at(-1)?.text ?? ''),
      after: [...(last ? around.next : []), ...(rest.includes(CLOSE) ? [letters(repeated)] : [])],
      alone: !outside(line),
      last,
    });
    return forBand || isInstruction(note) || quotes ? ` ${marksFor(note)} ` : withoutInner(note);
  });
  /** The line with all of a note that goes on in the next one; an echo stays divided. */
  const withWholeNote = (line: string, at: number) => {
    const next = all[at + 1] ?? '';
    const [start, end] = [/\([^()]*$/.exec(line)?.[0], /^[^()]*\)/.exec(next)?.[0]];
    if (!start || !end) return line;
    all[at + 1] = next.slice(end.length);
    const whole = `${line} ${end}`;
    if (!withoutNotes(whole, at).includes(start)) return whole;
    all[at + 1] = next;
    return line;
  };

  const add = (from: number, times: number) => {
    if (from < lines.length) repeats.push({ from, to: lines.length, times });
  };
  const close = (times = counted) => {
    // without a start it is from the last repeat on; one over several sections cannot be written out
    if (open.length || !openAbove) add(open.pop() ?? repeats.at(-1)?.to ?? 0, times);
    else openAbove = false;
    counted = 2;
  };
  /** "2x": behind a repeated part or a line, or below a block of lines. `rest`: the marks that follow on the line. */
  const repeat = (times: number, start: number, rest: readonly string[], at: number) => {
    const done = repeats.at(-1);
    if (rest.includes(CLOSE)) counted = times;
    else if (done?.to === lines.length) done.times = times;
    else if (open.length && !all.slice(at + 1).some((line) => line.includes(CLOSE))) close(times);
    else add(Math.max(start < lines.length ? start : block, done?.to ?? 0, open.at(-1) ?? 0), times);
  };

  for (const [at, line] of all.entries()) {
    if (!line.trim()) gap = true;
    const start = lines.length;
    const pieces = withoutNotes(withWholeNote(line, at), at).split(MARKS)
      .map((piece) => piece.replace(/\s+/g, ' ').trim());
    for (const [i, piece] of pieces.entries()) {
      if (piece === OPEN) open.push(lines.length);
      else if (piece === CLOSE) close();
      else if (piece[0] === TIMES) repeat(Number(piece[1]), start, pieces.slice(i + 1), at);
      else if (piece[0] === ENDING) {
        const behind = start < lines.length || undefined;
        const inFront = pieces.slice(i + 1).some((text) => !MARKS.test(text) && letters(text));
        endings.push({ n: Number(piece[1]), at: lines.length, behind: inFront ? false : behind });
      } else if (letters(piece) && !NOT_SUNG.test(piece) && !isRest(piece, sung)) {
        if (gap) block = lines.length;
        lines.push({ text: piece, first: gap });
        sung += outside(piece);
        gap = false;
      }
    }
  }

  return {
    sung: withEndings(withCount({ lines, repeats }, sections[0].label), endings),
    open: open.length > 0 || openAbove,
  };
}

/** Puts a first and a second ending among the repeats. */
function withEndings({ lines, repeats }: Sung, endings: readonly Ending[]): Sung {
  const found = endingRepeat(endings, repeats, lines.length);
  if (!found) return { lines, repeats };
  const { to, last } = found;
  const others = repeats.filter((repeat) => repeat.to !== to);
  const textFrom = (at: number) => letters(lines.slice(at, at + to - last).map(({ text }) => text).join(' '));
  // Without repeat marks they are for the first and the second time that the section comes in the song. They often only
  // have other chords.
  if (others.length === repeats.length && textFrom(last) === textFrom(to)) {
    return { lines: lines.filter((_, at) => at < to || at >= 2 * to - last), repeats };
  }
  return { lines, repeats: [...others, found] };
}

/** The lines of a section as they are sung: in the order of their repeats, divided at each border of one. */
export const writtenOut = ({ lines, repeats }: Sung): SungLine[][] =>
  piecesOf(lines.length, repeats).map(({ from, to }) => lines.slice(from, to));

/** "Verse 1a" with only a heading: the first part of verse 1, if its repeats divide it. */
function partOf(sung: Sung, label: string): Sung {
  const letter = /\d\s*([a-z])(?:\s*\(?\d+\s*x\)?)?$/i.exec(label.trim())?.[1].toLowerCase();
  const parts = new Map(piecesOf(sung.lines.length, sung.repeats).map((piece) => [piece.from, piece]));
  const part = letter && parts.size > 1 ? [...parts.values()][letter.charCodeAt(0) - 97] : undefined;
  return part ? { lines: sung.lines.slice(part.from, part.to), repeats: [] } : sung;
}

/** What a section means that has only a heading, "Chorus" further down or {chorus}; undefined if it is no such one. */
function recalled(sheet: readonly SongSection[], at: number, before: readonly (Sung | null)[]): Sung | undefined {
  const section = sheet[at];
  const last = (sections: readonly number[]) =>
    sections.flatMap((i) => (before[i]?.lines.length && !before[i].again ? [before[i]] : [])).at(-1);
  const above = sheet.slice(0, at);
  if (section.recall) return last([...above.keys()].filter((i) => above[i].kind === 'chorus'));
  const name = nameOfSection(section);
  if (!name || isForBand(section) || section.lines.some(({ type }) => type === 'lyrics')) return undefined;
  const same = last(matchSection({ kind: name.kind, n: name.numbers[0] }, above));
  return same && partOf(same, section.label);
}

/** The letters with which the sections of `sheet` go on, with and without brackets. */
function startOf(sheet: readonly SongSection[]): string[] {
  const texts = sheet.map(({ lines }) => lines.map(read).join(' '));
  const next = texts.find(outside);
  return next ? [letters(next), outside(next)] : [];
}

const known = new WeakMap<readonly SongSection[], (Sung | null)[]>();

/** What is sung in each section of a sheet; null for one that goes on with the one above. */
export function sungSections(sheet: readonly SongSection[]): readonly (Sung | null)[] {
  let all = known.get(sheet);
  if (all) return all;
  all = [];
  let [before, open] = ['', false];
  for (const at of sheet.keys()) {
    if (goesOn(sheet, at)) {
      all.push(null);
      continue;
    }
    const again = recalled(sheet, at, all);
    const whole = wholeSection(sheet, at);
    const section = again ? { sung: { ...withCount(again, sheet[at].label), again: true as const }, open }
      : readSection(whole, { before, open, next: startOf(sheet.slice(at + whole.length)) });
    all.push(section.sung);
    open = section.open;
    before += outside(section.sung.lines.map(({ text }) => text).join(' '));
  }
  known.set(sheet, all);
  return all;
}
