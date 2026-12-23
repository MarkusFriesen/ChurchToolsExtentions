// Joins a parsed ChordPro song, the key planned in ChurchTools and the device's key choice into what the chord
// sheet shows.

import { parseChordPro, type ParsedSong, type SongSection } from './parse';
import { guessKey, mod12, parseKey, transposeChord, transposeKey, usesGermanNames, type Key } from './music';

/**
 * What the musician chose for a song on this device: the key's root (0 = C … 11 = B). Older saved choices may
 * also carry a `capo`, which is ignored.
 */
export interface KeySettings {
  key: number;
}

export interface PreparedSong {
  song: ParsedSong;
  /** Key the chords in the file are written in; null when nothing tells (no chords). */
  writtenKey: Key | null;
  /** Key the file sounds in: written key plus the file's own {capo}. */
  fileKey: Key | null;
  /** Key of the planned arrangement in ChurchTools. */
  plannedKey: Key | null;
  /** The file spells B as H. */
  german: boolean;
}

function allChords(sections: SongSection[]): string[] {
  const chords: string[] = [];
  for (const s of sections) for (const l of s.lines) if (l.type === 'lyrics') for (const seg of l.segments) if (seg.chord) chords.push(seg.chord);
  return chords;
}

export function prepareSong(text: string, ctKey: string | null): PreparedSong {
  const song = parseChordPro(text);
  const chords = allChords(song.sections);
  const german = usesGermanNames(chords);
  const writtenKey = parseKey(song.meta.key) ?? guessKey(chords);
  const fileKey = writtenKey ? transposeKey(writtenKey, song.meta.capo) : null;
  const plannedKey = parseKey(ctKey);
  return { song, writtenKey, fileKey, plannedKey, german };
}

/** The key the song is sung in: the planned key from ChurchTools, else the key the file sounds in. */
function songKeyOf(p: PreparedSong): Key | null {
  return p.plannedKey ?? p.fileKey;
}

/** Without a saved choice: the key the song is sung in. */
export function defaultSettings(p: PreparedSong): KeySettings | null {
  const key = songKeyOf(p);
  if (!key || !p.writtenKey) return null;
  return { key: key.root };
}

export interface ResolvedKeys {
  /** The key the chords are shown in. */
  key: Key;
  /** How far the chords in the file are moved. */
  semitones: number;
  /** The key the song is sung in (planned key, else the file's). */
  songKey: Key;
  /** The capo that makes the chords as shown sound in `songKey` (song in F, shown in E: 1); 0 = none. */
  capo: number;
}

export function resolveKeys(p: PreparedSong, settings: KeySettings | null): ResolvedKeys | null {
  const s = settings ?? defaultSettings(p);
  const sung = songKeyOf(p);
  if (!s || !sung || !p.writtenKey) return null;
  const key: Key = { root: mod12(s.key), minor: p.writtenKey.minor };
  const songKey: Key = { root: sung.root, minor: p.writtenKey.minor };
  return {
    key,
    semitones: mod12(key.root - p.writtenKey.root),
    songKey,
    // a capo only raises the pitch, so it is counted from the chosen key up to the song's
    capo: mod12(songKey.root - key.root),
  };
}

/** The chord as shown: moved into the chosen key. */
export function displayChord(chord: string, p: PreparedSong, keys: ResolvedKeys | null): string {
  if (!keys || keys.semitones === 0) return chord;
  return transposeChord(chord, keys.semitones, keys.key, p.german);
}
