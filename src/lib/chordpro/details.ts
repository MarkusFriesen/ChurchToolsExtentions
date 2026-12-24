// Completes the header of a ChordPro file: key, tempo and time that the file does not state are taken from the
// song's arrangement in ChurchTools.

import type { ArrangementDetails } from '@/lib/chordProTypes';
import { guessKey, keyName, parseKey, transposeKey, type Key } from './music';
import { HEADING, parseDirective } from './parse';
import { prepareSong } from './sheet';

const DETAILS = ['key', 'tempo', 'time'] as const;
export type DetailName = (typeof DETAILS)[number];

export interface CompletedText {
  text: string;
  /** What was added, in the order of the lines. */
  added: { name: DetailName; value: string }[];
  /**
   * The key the Live view took the chords to be in so far, if the added key is another one. The key of a file is
   * the one its chords are written in, so an added key that is wrong would make Live transpose wrongly.
   */
  otherKey: string | null;
}

/** Directives that make up the header; new lines go below the last of them. */
const HEADER =
  /^(title|subtitle|artist|composer|lyricist|arranger|copyright|ccli\w*|key|capo|tempo|time|duration|album|year|meta)$/;

/** The first line of the song itself: a section, a heading or a line with chords. */
function startsSong(line: string): boolean {
  const directive = line.startsWith('{') ? parseDirective(line) : null;
  if (directive) {
    const { name, value } = directive;
    return name.startsWith('start_of_') || name === 'chorus' || (name.startsWith('comment') && HEADING.test(value));
  }
  return !line.startsWith('#') && (line.includes('[') || HEADING.test(line));
}

/** "{key: G}" and "{meta: key G}" -> the detail and its value. */
function readDetail(name: string, value: string): { name: DetailName; value: string } | null {
  const [, metaName, metaValue] = (name === 'meta' && /^(\S+)\s*(.*)$/.exec(value)) || [null, name, value];
  const detail = DETAILS.find((d) => d === metaName.toLowerCase());
  return detail ? { name: detail, value: metaValue } : null;
}

/** The key the chords are written in: with a {capo}, that is below the (sounding) key in ChurchTools. */
function writtenKey(raw: string, capo: number, firstChord: Key | null): string {
  const key = parseKey(raw);
  if (!key || !capo || firstChord?.root === key.root) return raw;
  return keyName(transposeKey(key, -capo));
}

/**
 * Adds {key}, {tempo} and {time} to the top of the file where they are missing or empty. Only the header counts:
 * a {key} further down is a change of key within the song. What ChurchTools does not know is not added.
 */
export function addMissingDetails(source: string, details: ArrangementDetails): CompletedText {
  const lines = source.split('\n');
  const found = new Set<DetailName>();
  const empty = new Map<DetailName, number>();
  let insertAt = 0;
  for (const [i, raw] of lines.entries()) {
    const line = raw.trim();
    if (startsSong(line)) break;
    const directive = parseDirective(line);
    if (!directive || !HEADER.test(directive.name)) continue;
    insertAt = i + 1;
    const detail = readDetail(directive.name, directive.value);
    if (detail?.value) found.add(detail.name);
    else if (detail) empty.set(detail.name, i);
  }

  const before = prepareSong(source, null);
  const chords = before.song.sections.flatMap((s) => s.lines).flatMap((l) => (l.type === 'lyrics' ? l.segments : []));
  const firstChord = guessKey(chords.flatMap((s) => s.chord ?? []));
  const values: Record<DetailName, string | null> = {
    key: details.key && writtenKey(details.key, before.song.meta.capo, firstChord),
    tempo: details.bpm === null ? null : String(details.bpm),
    time: details.beat,
  };

  const added: CompletedText['added'] = [];
  const inserted: string[] = [];
  for (const name of DETAILS) {
    const value = values[name];
    if (!value || found.has(name)) continue;
    const at = empty.get(name);
    if (at === undefined) inserted.push(`{${name}: ${value}}`);
    else lines[at] = `{${name}: ${value}}`;
    added.push({ name, value });
  }
  lines.splice(insertAt, 0, ...inserted);

  const newKey = parseKey(added.find((a) => a.name === 'key')?.value);
  const doubtful =
    newKey && before.writtenKey && before.writtenKey.root !== newKey.root && firstChord?.root !== newKey.root;
  const otherKey = doubtful && before.writtenKey ? keyName(before.writtenKey) : null;
  return { text: lines.join('\n'), added, otherKey };
}
