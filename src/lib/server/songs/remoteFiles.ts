import * as store from './store';
import type { RemoteFile } from './store';

/** Finds files of the last ChurchTools listing by their local name (compared case-insensitively). */

export const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

interface RemoteGroup {
  first: RemoteFile;
  localName: string;
  count: number;
}

/** Remote files with a configured extension, grouped by (case-insensitive) local name. */
export function groupRemote(files: RemoteFile[], extensions: readonly string[]): Map<string, RemoteGroup> {
  const groups = new Map<string, RemoteGroup>();
  for (const file of files) {
    if (!store.matchesExtension(file.name, extensions)) continue;
    const localName = store.toLocalName(file.name);
    if (!localName) continue;
    const key = localName.toLowerCase();
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { first: file, localName, count: 1 });
  }
  return groups;
}

/** The first ChurchTools file (last listing) that maps to the local name. */
export async function findRemote(name: string): Promise<RemoteFile | undefined> {
  const settings = await store.getSettings();
  return groupRemote((await store.getCatalog()).files, settings.extensions).get(name.toLowerCase())?.first;
}

/** What the store knows about where its file came from. */
async function findEntry(name: string) {
  const entries = await store.getManifestEntries();
  return entries[name] ?? Object.values(entries).find((e) => sameName(e.name, name));
}

/** Song category of a stored or listed file (null: unknown, e.g. uploaded into the store). */
export async function fileCategory(name: string): Promise<number | null> {
  const remote = await findRemote(name);
  return (remote ?? (await findEntry(name)))?.categoryId ?? null;
}

/**
 * Song category of the content in the store. It differs from `fileCategory` if the name has moved on to another song in
 * ChurchTools since the file was loaded: what is stored then still belongs to the song it came from.
 */
export async function storedCategory(name: string): Promise<number | null> {
  const [remote, entry] = [await findRemote(name), await findEntry(name)];
  const source = entry && entry.songId !== remote?.songId ? entry : (remote ?? entry);
  return source?.categoryId ?? null;
}
