import path from 'node:path';
import { HttpError } from '../../http';
import { storeDir } from './state';

const MAX_NAME_LENGTH = 180;

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

/**
 * Maps a ChurchTools file name to a safe local file name (no path separators, no characters
 * that are invalid on Windows, no leading dot, NFC normalized). Returns null if nothing is left.
 */
export function toLocalName(raw: string): string | null {
  let name = raw
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, '_')
    .trim()
    .replace(/^\.+/, '')
    .replace(/[. ]+$/, '');
  if (name.length > MAX_NAME_LENGTH) {
    const ext = path.extname(name).slice(0, 12);
    name = name.slice(0, MAX_NAME_LENGTH - ext.length).trimEnd() + ext;
  }
  if (WINDOWS_RESERVED.test(name)) name = `_${name}`;
  return name && name !== '.' && name !== '..' ? name : null;
}

/** Validates a file name sent by the browser; it must already be a safe local name. */
export function parseLocalName(raw: unknown): string {
  if (typeof raw !== 'string' || !raw || raw.length > 400) throw new HttpError(400, (m) => m.invalidFileName);
  const name = toLocalName(raw);
  if (!name || name !== raw) throw new HttpError(400, (m) => m.invalidFileName);
  return name;
}

/** Absolute path of a song file; guards against path traversal. */
export function songFilePath(name: string): string {
  const dir = storeDir();
  const full = path.resolve(/*turbopackIgnore: true*/ dir, name);
  if (path.dirname(full) !== dir || path.basename(full) !== name || name.startsWith('.')) {
    throw new HttpError(400, (m) => m.invalidFileName);
  }
  return full;
}
