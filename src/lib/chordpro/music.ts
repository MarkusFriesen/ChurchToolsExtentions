// Keys and chords: everything the Live view needs to move a song into another key.

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** The twelve keys as offered in the key picker (the usual spelling of each). */
export const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

export interface Key {
  /** 0 = C … 11 = B */
  root: number;
  minor: boolean;
}

export const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** Semitone of a note name: "C", "F#", "Bb", German "H" (= B) and "B" when `german` (= Bb). */
export function noteIndex(name: string, german = false): number | null {
  const m = /^([A-Ha-h])(#|b|♯|♭|is|es|s)?$/.exec(name.trim());
  if (!m) return null;
  const letter = m[1].toUpperCase();
  const base: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: german ? 10 : 11, H: 11 };
  let n = base[letter];
  const acc = m[2] ?? '';
  if (acc === '#' || acc === '♯' || acc === 'is') n += 1;
  else if (acc === 'b' || acc === '♭' || acc === 'es' || acc === 's') n -= 1;
  return mod12(n);
}

/** "G", "Em", "F#m", "Bb", "A minor", "D-Dur" -> key; null if it cannot be read. */
export function parseKey(raw: string | null | undefined): Key | null {
  if (!raw) return null;
  const m = /^\s*([A-Ha-h])(#|b|♯|♭)?\s*(m(?!aj)|min|minor|moll|-moll)?/i.exec(raw);
  if (!m) return null;
  const root = noteIndex(m[1].toUpperCase() + (m[2] ?? ''));
  if (root === null) return null;
  // a lower-case letter is a minor key in German notation ("e" = e-Moll)
  const minor = !!m[3] || (/^[a-h]$/.test(m[1]) && !m[3] && raw.trim().length <= 2 && m[1] !== m[1].toUpperCase());
  return { root, minor };
}

/** Whether a key is written with flats (F, Bb, Eb …; Dm, Gm, Cm …). */
function prefersFlats(key: Key): boolean {
  const major = key.minor ? mod12(key.root + 3) : key.root;
  return [5, 10, 3, 8, 1].includes(major); // F Bb Eb Ab Db; Gb/F# is written with a sharp
}

export function noteName(index: number, flats: boolean, german = false): string {
  const name = (flats ? FLAT_NAMES : SHARP_NAMES)[mod12(index)];
  if (!german) return name;
  if (name === 'B') return 'H';
  if (name === 'Bb') return 'B';
  return name;
}

export function keyName(key: Key, german = false): string {
  const list = key.minor ? MINOR_KEYS : MAJOR_KEYS;
  const name = list[mod12(key.root)];
  if (!german) return name;
  const root = name.replace(/m$/, '');
  const g = root === 'B' ? 'H' : root === 'Bb' ? 'B' : root;
  return key.minor ? `${g}m` : g;
}

export const transposeKey = (key: Key, semitones: number): Key => ({
  root: mod12(key.root + semitones),
  minor: key.minor,
});


/** A chord split into root, the rest ("m7", "sus4") and an optional bass note ("/F#"). */
const CHORD = /^([A-H])(#|b|♯|♭)?([^/\s]*)(?:\/([A-H])(#|b|♯|♭)?)?$/;

/** Whether the song spells B as H (German notation): any chord rooted on H. */
export function usesGermanNames(chords: Iterable<string>): boolean {
  for (const c of chords) if (/^\(?H(?![a-z]{2})/.test(c.trim())) return true;
  return false;
}

/**
 * Moves a chord by `semitones`, spelling the result for `target` (sharps or flats). Anything that is not a chord
 * ("N.C.", "x2", "|", annotations) is returned unchanged; parentheses around a chord are kept.
 */
export function transposeChord(chord: string, semitones: number, target: Key, german = false): string {
  const wrapped = /^\((.*)\)$/.exec(chord.trim());
  if (wrapped) return `(${transposeChord(wrapped[1], semitones, target, german)})`;
  const m = CHORD.exec(chord.trim());
  if (!m) return chord;
  const [, root, acc, rest, bass, bassAcc] = m;
  // "Bes" style suffixes are not used in chord files; the rest must look like a chord quality
  if (rest && !/^(m|min|maj|M|dim|aug|sus|add|\+|-|o|ø|°|[0-9]|\(|b|#|alt|no)/.test(rest)) return chord;
  const r = noteIndex(root + (acc ?? ''), german);
  if (r === null) return chord;
  const flats = prefersFlats(target);
  let out = noteName(r + semitones, flats, german) + rest;
  if (bass) {
    const b = noteIndex(bass + (bassAcc ?? ''), german);
    if (b !== null) out += '/' + noteName(b + semitones, flats, german);
  }
  return out;
}

/** The key the chords suggest when the file and ChurchTools state none: the first chord. */
export function guessKey(chords: string[]): Key | null {
  for (const c of chords) {
    const m = CHORD.exec(c.trim().replace(/^\(|\)$/g, ''));
    if (!m) continue;
    const root = noteIndex(m[1] + (m[2] ?? ''));
    if (root === null) continue;
    return { root, minor: /^m(?!aj)/.test(m[3] ?? '') };
  }
  return null;
}
