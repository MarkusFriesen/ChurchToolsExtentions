import { randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ensureStore, metaFile, state, tmpFile } from './state';

export async function readJson<T>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error(`[songs] cannot read ${path.basename(file)}, starting fresh: ${(err as Error).message}`);
    }
    return undefined;
  }
}


const tmpPath = (): string => tmpFile(`${Date.now()}-${randomBytes(6).toString('hex')}.tmp`);

/** Writes via a temp file + rename, so readers never see half-written files. */
export async function writeAtomic(target: string, data: string | Uint8Array): Promise<void> {
  await ensureStore();
  const tmp = tmpPath();
  try {
    await fs.writeFile(tmp, data);
    await fs.rename(tmp, target);
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    throw err;
  }
}

/**
 * Queues a write of a metadata file. `serialize` runs when the write starts, so a queued
 * write always stores the latest in-memory state and writes never overtake each other.
 */
export function persist(file: string, serialize: () => unknown): Promise<void> {
  const s = state();
  const previous = s.saves.get(file) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(() => writeAtomic(metaFile(file), JSON.stringify(serialize())));
  s.saves.set(file, next);
  return next;
}
