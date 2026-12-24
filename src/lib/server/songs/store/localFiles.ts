import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { HttpError } from '../../http';
import { songFilePath } from './fileNames';
import { writeAtomic } from './persistence';
import { matchesExtension } from './settings';
import { ensureStore, state, storeDir, touch } from './state';
import type { LocalFile, ManifestEntry, WrittenFile } from './types';

export const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** Lists the song files in the store with one of the given extensions. */
export async function listLocalFiles(extensions: readonly string[]): Promise<LocalFile[]> {
  await ensureStore();
  const dir = storeDir();
  const entries = await fs.readdir(/*turbopackIgnore: true*/ dir, { withFileTypes: true });
  const names = entries.filter((e) => e.isFile() && !e.name.startsWith('.') && matchesExtension(e.name, extensions)).map((e) => e.name);
  const files = await Promise.all(
    names.map(async (name) => {
      try {
        const stat = await fs.stat(path.join(/*turbopackIgnore: true*/ dir, name));
        return { name, size: stat.size, mtimeMs: stat.mtimeMs };
      } catch {
        return null; // deleted meanwhile
      }
    }),
  );
  return files.filter((f): f is LocalFile => f !== null);
}

export async function statLocalFile(name: string): Promise<LocalFile | null> {
  try {
    const stat = await fs.stat(songFilePath(name));
    return stat.isFile() ? { name, size: stat.size, mtimeMs: stat.mtimeMs } : null;
  } catch {
    return null;
  }
}

async function localHash(file: LocalFile): Promise<string> {
  const cache = state().hashCache;
  const cached = cache.get(file.name);
  if (cached && cached.size === file.size && cached.mtimeMs === file.mtimeMs) return cached.sha256;
  const hash = sha256(await fs.readFile(songFilePath(file.name)));
  cache.set(file.name, { size: file.size, mtimeMs: file.mtimeMs, sha256: hash });
  return hash;
}

/**
 * True if the local file still has the content recorded in the manifest. Size + mtime equal
 * to what the app wrote count as unchanged (like rsync); otherwise the content hash decides.
 */
export async function isUnchangedSinceSync(file: LocalFile, entry: ManifestEntry | undefined): Promise<boolean> {
  if (!entry) return false;
  if (file.size !== entry.size) return false;
  if (file.mtimeMs === entry.mtimeMs) return true;
  try {
    return (await localHash(file)) === entry.sha256;
  } catch {
    return false;
  }
}

export async function readSongFile(name: string): Promise<Uint8Array> {
  try {
    return await fs.readFile(songFilePath(name));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw new HttpError(404, (m) => m.fileNotInStore(name));
    throw err;
  }
}

/** Writes a song file atomically and returns what the manifest needs. */
export async function writeSongFile(name: string, bytes: Uint8Array): Promise<WrittenFile> {
  const target = songFilePath(name);
  await writeAtomic(target, bytes);
  const stat = await fs.stat(target);
  const hash = sha256(bytes);
  state().hashCache.set(name, { size: stat.size, mtimeMs: stat.mtimeMs, sha256: hash });
  touch();
  return { size: stat.size, mtimeMs: stat.mtimeMs, sha256: hash };
}

/** Number and total size of the local song files with the configured extensions. */
export async function storeStats(extensions: readonly string[]): Promise<{ fileCount: number; totalBytes: number }> {
  const files = await listLocalFiles(extensions);
  return { fileCount: files.length, totalBytes: files.reduce((sum, f) => sum + f.size, 0) };
}
