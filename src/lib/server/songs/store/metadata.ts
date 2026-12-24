import { persist, readJson } from './persistence';
import { metaFile, state, touch } from './state';
import type { Catalog, Manifest, ManifestEntry, RemoteFile, StoredSyncJob } from './types';

/** The JSON files of the store that the app writes itself: manifest, catalog and the last job. */

// --- manifest ------------------------------------------------------------------------

async function manifest(): Promise<Manifest> {
  const s = state();
  if (!s.manifest) {
    const loaded = await readJson<Manifest>(metaFile('manifest.json'));
    s.manifest = loaded?.version === 1 && loaded.files && typeof loaded.files === 'object' ? loaded : { version: 1, files: {} };
  }
  return s.manifest;
}

export async function getManifestEntries(): Promise<Record<string, ManifestEntry>> {
  return (await manifest()).files;
}

export async function setManifestEntry(entry: ManifestEntry): Promise<void> {
  (await manifest()).files[entry.name] = entry;
  touch();
}

export async function saveManifest(): Promise<void> {
  const m = await manifest();
  await persist('manifest.json', () => m);
}

// --- catalog (last ChurchTools listing) ----------------------------------------------

export async function getCatalog(): Promise<Catalog> {
  const s = state();
  if (!s.catalog) {
    const loaded = await readJson<Catalog>(metaFile('catalog.json'));
    s.catalog =
      loaded?.version === 1 && Array.isArray(loaded.files) ? loaded : { version: 1, fetchedAt: null, files: [] };
  }
  return s.catalog;
}

export async function saveCatalog(files: RemoteFile[], fetchedAt: string): Promise<void> {
  const s = state();
  s.catalog = { version: 1, fetchedAt, files };
  touch();
  const catalog = s.catalog;
  await persist('catalog.json', () => catalog);
}

/** Replaces the files of one song in the catalog (after a per-file action fetched it fresh). */
export async function updateCatalogSong(songId: number, files: RemoteFile[]): Promise<void> {
  const catalog = await getCatalog();
  if (!catalog.fetchedAt) return; // never loaded: one song alone would look like the complete list
  const others = catalog.files.filter((f) => f.songId !== songId);
  await saveCatalog([...others, ...files], catalog.fetchedAt);
}

// --- last job ------------------------------------------------------------------------

export async function getLastJob(): Promise<StoredSyncJob | null> {
  const s = state();
  if (s.lastJob === undefined) s.lastJob = (await readJson<StoredSyncJob>(metaFile('last-job.json'))) ?? null;
  return s.lastJob;
}

export async function saveLastJob(job: StoredSyncJob): Promise<void> {
  const s = state();
  s.lastJob = job;
  await persist('last-job.json', () => job);
}
