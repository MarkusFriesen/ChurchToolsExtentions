import path from 'node:path';
import type { SyncSettings } from '@/lib/syncTypes';
import { HttpError } from '../../http';
import { persist, readJson } from './persistence';
import { metaFile, state, touch } from './state';

export const DEFAULT_EXTENSIONS = ['.sng'];
const EXTENSION_PATTERN = /^\.[a-z0-9]{1,10}$/;
export const MAX_EXTENSIONS = 10;

export function normalizeExtensions(raw: unknown): string[] {
  if (!Array.isArray(raw)) throw new HttpError(400, (m) => m.invalidExtensions);
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') throw new HttpError(400, (m) => m.invalidExtensions);
    let ext = item.trim().toLowerCase();
    if (ext && !ext.startsWith('.')) ext = `.${ext}`;
    if (!EXTENSION_PATTERN.test(ext)) throw new HttpError(400, (m) => m.invalidExtension(item.slice(0, 20)));
    if (!result.includes(ext)) result.push(ext);
  }
  if (result.length < 1 || result.length > MAX_EXTENSIONS) {
    throw new HttpError(400, (m) => m.extensionCount(MAX_EXTENSIONS));
  }
  return result;
}

export async function getSettings(): Promise<SyncSettings> {
  const s = state();
  if (!s.settings) {
    const loaded = await readJson<SyncSettings>(metaFile('settings.json'));
    let extensions = DEFAULT_EXTENSIONS;
    try {
      if (loaded?.extensions) extensions = normalizeExtensions(loaded.extensions);
    } catch {
      // invalid file: keep defaults
    }
    s.settings = { extensions };
  }
  return s.settings;
}

export async function saveSettings(settings: SyncSettings): Promise<SyncSettings> {
  const s = state();
  s.settings = { extensions: normalizeExtensions(settings.extensions) };
  touch();
  const saved = s.settings;
  await persist('settings.json', () => saved);
  return saved;
}

export function matchesExtension(name: string, extensions: readonly string[]): boolean {
  const ext = path.extname(name).toLowerCase();
  return ext !== '' && extensions.includes(ext);
}
