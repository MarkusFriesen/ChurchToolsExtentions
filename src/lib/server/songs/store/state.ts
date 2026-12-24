import { promises as fs } from 'node:fs';
import path from 'node:path';
import { getSongsDir } from '../../config';
import { HttpError } from '../../http';
import type { StoreState } from './types';

const META_DIR = '.songsync';
const TMP_DIR = 'tmp';

// --- state (kept on globalThis: shared by all route bundles and survives dev HMR) -----

const STATE_KEY = Symbol.for('event-song-downloader.songStore');

export function state(): StoreState {
  const g = globalThis as unknown as Record<symbol, StoreState | undefined>;
  const dir = getSongsDir();
  let s = g[STATE_KEY];
  if (!s || s.dir !== dir) {
    s = { dir, hashCache: new Map(), lock: Promise.resolve(), saves: new Map(), version: 0 };
    g[STATE_KEY] = s;
  }
  return s;
}

export const storeDir = (): string => state().dir;
export const storeVersion = (): number => state().version;
export const touch = (): void => {
  state().version++;
};
const metaDir = (...parts: string[]): string => path.join(/*turbopackIgnore: true*/ storeDir(), META_DIR, ...parts);
/** Path of a metadata file. */
export const metaFile = (file: string): string => metaDir(file);
/** Path of a temporary file in the store (same volume, so it can be renamed to its target). */
export const tmpFile = (file: string): string => metaDir(TMP_DIR, file);

/** Serializes store mutations (file writes + manifest updates) of per-file actions. */
export function withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
  const s = state();
  const run = s.lock.then(fn, fn);
  s.lock = run.catch(() => undefined);
  return run;
}

export async function ensureStore(): Promise<void> {
  try {
    await fs.mkdir(metaDir(TMP_DIR), { recursive: true });
  } catch (err) {
    console.error(`[songs] cannot create store directory: ${(err as NodeJS.ErrnoException).code ?? 'unknown error'}`);
    throw new HttpError(500, (m) => m.storeDirNotCreatable);
  }
}
