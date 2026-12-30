// The services prepared for the offline hub: one JSON file per event in HUB_DATA_DIR. Written while the computer is
// online ("Download for offline"), and all the hub knows of ChurchTools afterwards.

import { randomBytes } from 'node:crypto';
import { constants, promises as fs } from 'node:fs';
import path from 'node:path';
import type { LiveEvent, LiveSetlist, OfflineCopy } from '@/lib/liveTypes';
import { getHubDataDir } from '../config';
import { isObject } from '../raw';

export interface Snapshot {
  savedAt: string;
  setlist: LiveSetlist;
}

const FILE = /^(\d{1,9})\.json$/;
/** `eventId` comes from parseEventId or a file name that matches FILE: always a number, never a path. */
const fileOf = (eventId: number) => path.join(/*turbopackIgnore: true*/ getHubDataDir(), `${eventId}.json`);

function isSnapshot(value: unknown, eventId: number): value is Snapshot {
  if (!isObject(value) || typeof value.savedAt !== 'string' || !isObject(value.setlist)) return false;
  const { event, songs } = value.setlist;
  return isObject(event) && event.id === eventId && typeof event.startDate === 'string' && Array.isArray(songs);
}

/** A prepared event; null if there is none. A file that cannot be read counts as none. */
export async function readSnapshot(eventId: number): Promise<Snapshot | null> {
  try {
    const value: unknown = JSON.parse(await fs.readFile(fileOf(eventId), 'utf8'));
    if (isSnapshot(value, eventId)) return value;
    console.error(`[hub] ${eventId}.json is not a prepared event`);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error(`[hub] cannot read ${eventId}.json: ${(err as Error).message}`);
    }
  }
  return null;
}

/** All prepared events, by date. */
export async function listSnapshots(): Promise<Snapshot[]> {
  const names = await fs.readdir(getHubDataDir()).catch(() => [] as string[]);
  const ids = names.flatMap((name) => FILE.exec(name)?.[1] ?? []).map(Number);
  const all = await Promise.all(ids.map(readSnapshot));
  return all
    .filter((s) => s !== null)
    .sort((a, b) => a.setlist.event.startDate.localeCompare(b.setlist.event.startDate));
}

/** As in the Live list, an event stays for a day. */
const KEEP_MS = 24 * 60 * 60 * 1000;

/** The prepared events that are not over. */
export async function listUpcoming(): Promise<Snapshot[]> {
  const from = Date.now() - KEEP_MS;
  return (await listSnapshots())
    .filter(({ setlist: { event } }) => Date.parse(event.endDate || event.startDate) >= from);
}

/** Writes a temporary file and renames it, so nobody ever reads half an event. */
export async function writeSnapshot(setlist: LiveSetlist): Promise<Snapshot> {
  const snapshot: Snapshot = { savedAt: new Date().toISOString(), setlist };
  const target = fileOf(setlist.event.id);
  const temporary = `${target}.${randomBytes(6).toString('hex')}.tmp`;
  await fs.mkdir(getHubDataDir(), { recursive: true });
  try {
    await fs.writeFile(temporary, JSON.stringify(snapshot));
    await fs.rename(temporary, target);
  } catch (err) {
    await fs.rm(temporary, { force: true }).catch(() => undefined);
    throw err;
  }
  return snapshot;
}

/** Whether events can be prepared here. Not in a container without a writable folder, for example. */
export async function canWriteSnapshots(): Promise<boolean> {
  try {
    await fs.mkdir(getHubDataDir(), { recursive: true });
    await fs.access(getHubDataDir(), constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export const toLiveEvent = ({ setlist }: Snapshot): LiveEvent => ({ ...setlist.event, songs: setlist.songs.length });

export const toOfflineCopy = ({ savedAt, setlist }: Snapshot): OfflineCopy => ({
  id: setlist.event.id,
  savedAt,
  failed: setlist.songs.filter((s) => s.chordProStatus === 'failed' || s.chordPro?.plannedFailed).length,
});
