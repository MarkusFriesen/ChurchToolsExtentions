import type { ChordProRef, ChordProSaveRequest } from '@/lib/chordProTypes';
import { HttpError } from '../http';

/** ChordPro files: which ones they are, their text, and the requests of the chord sheet editor. */

/** File endings of ChordPro files. */
const CHORDPRO_EXTENSIONS = ['.cho', '.chordpro', '.chopro', '.crd'];
export const isChordPro = (name: string): boolean =>
  CHORDPRO_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext));

/** A ChordPro file is plain text: a few hundred KB is far more than any song needs. */
export const MAX_CHORDPRO_BYTES = 512 * 1024;
export const CHORDPRO_TIMEOUT_MS = 15_000;

const BOM = '\ufeff';

export function decodeText(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  return text.startsWith(BOM) ? text.slice(1) : text;
}

export const toUnixLines = (text: string): string => text.replace(/\r\n?/g, '\n');

/** The text as UTF-8, with the byte order mark and line ends of the file it replaces. */
export function encodeLike(original: Uint8Array, text: string): Uint8Array {
  const hasBom = original[0] === 0xef && original[1] === 0xbb && original[2] === 0xbf;
  const hasCrLf = decodeText(original).includes('\r\n');
  const lines = toUnixLines(text);
  return new TextEncoder().encode((hasBom ? BOM : '') + (hasCrLf ? lines.replace(/\n/g, '\r\n') : lines));
}

// --- requests ------------------------------------------------------------------------

function parseId(raw: unknown): number {
  const id = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) throw new HttpError(400, 'Invalid id');
  return id;
}

export function parseChordProRef(raw: { songId: unknown; arrangementId: unknown; name: unknown }): ChordProRef {
  const { name } = raw;
  if (typeof name !== 'string' || name.length > 400 || !isChordPro(name)) throw new HttpError(400, (m) => m.invalidFileName);
  return { songId: parseId(raw.songId), arrangementId: parseId(raw.arrangementId), name };
}

export function parseChordProSave(body: Record<string, unknown>): ChordProSaveRequest {
  const ref = parseChordProRef({ songId: body.songId, arrangementId: body.arrangementId, name: body.name });
  const { text, version, overwrite } = body;
  if (typeof text !== 'string' || typeof version !== 'string') throw new HttpError(400, 'Invalid text or version');
  if (!text.trim()) throw new HttpError(400, (m) => m.fileEmpty);
  return { ...ref, text, version, overwrite: overwrite === true };
}
