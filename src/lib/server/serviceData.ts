import type { ChurchToolsContext } from './auth';
import { fetchAllEvents, getStatus, type RawEvent } from './churchtools';
import { cached, markChanged, peek, readBy, REFRESH_MS, type Cached } from './ctCache';
import { HttpError } from './http';
import { asArray, isObject, type Raw } from './raw';
import { ACCESS_TTL_MS, permissionFingerprint } from './songs/access';

/**
 * Events, agendas, their songs and the song files, read through the cache (ctCache.ts).
 *
 * What ChurchTools shows depends on the user, so not everything is shared:
 * - Events are cached per user: this is also the check that the user may (still) see an event, and that the login is
 * valid.
 * - Agendas and their songs are shared by the users who see the event with the same ChurchTools permissions. Being
 *   assigned to the event can grant access too, so assigned users have their own copy. If any of this is unknown,
 *   nothing is shared.
 * - Song files are shared, but only looked up for files listed in songs the user has just read.
 */


const SONGS = 'songs:';
const eventsPrefix = (userId: number) => `events:${userId}:`;

/** The user's events in the range (`YYYY-MM-DD`). */
export async function readEvents({ client, user }: ChurchToolsContext, from: string, to: string): Promise<RawEvent[]> {
  return (await cached(`${eventsPrefix(user.id)}${from}:${to}`, () => fetchAllEvents(client, from, to))).value;
}

async function loadEvent({ client, user }: ChurchToolsContext, eventId: number): Promise<RawEvent> {
  const listed = peek<RawEvent[]>(eventsPrefix(user.id), REFRESH_MS).flat().find((e) => e.id === eventId);
  if (listed) return listed;
  return (await cached(`event:${user.id}:${eventId}`, () => client.get<RawEvent>(`/events/${eventId}`))).value;
}

/** One event as the user sees it; null if ChurchTools does not return it. */
export async function readEvent(ctx: ChurchToolsContext, eventId: number): Promise<RawEvent | null> {
  try {
    return await loadEvent(ctx, eventId);
  } catch (err) {
    const status = getStatus(err);
    if (status === 401 || status === 429) throw err;
    return null;
  }
}

/** The users who get the same agenda of this event from ChurchTools (part of the cache key). */
async function audience({ client, user }: ChurchToolsContext, event: RawEvent | null): Promise<string> {
  const onlyThisUser = `user-${user.id}`;
  if (!event || !Array.isArray(event.eventServices)) return onlyThisUser;
  const fingerprint = await permissionFingerprint(client, user);
  if (!fingerprint) return onlyThisUser;
  const assigned = asArray(event.eventServices).some((s) => s.personId === user.id);
  return `${fingerprint}${assigned ? '-assigned' : ''}`;
}

/** Identifies the event's agenda and songs as this user gets them. */
export async function audienceKey(ctx: ChurchToolsContext, eventId: number, event: RawEvent | null): Promise<string> {
  return `${eventId}:${await audience(ctx, event)}`;
}

/** `event`: from `readEvents` / `readEvent`. Throws ChurchTools' 404 if the event has no agenda. */
export async function readAgenda(
  ctx: ChurchToolsContext,
  eventId: number,
  event: RawEvent | null,
): Promise<Cached<unknown>> {
  return cached(`agenda:${await audienceKey(ctx, eventId, event)}`, () =>
    ctx.client.get<unknown>(`/events/${eventId}/agenda`),
  );
}

/** 403 unless ChurchTools lets the user see the event or its agenda, i.e. the user can open it in the app. */
export async function requireEventAccess(ctx: ChurchToolsContext, eventId: number): Promise<void> {
  const refused = (err: unknown) => {
    const status = getStatus(err);
    if (status !== 403 && status !== 404) throw err; // no answer about the access
  };
  try {
    await loadEvent(ctx, eventId);
    return;
  } catch (err) {
    refused(err);
  }
  try {
    await readAgenda(ctx, eventId, null);
  } catch (err) {
    refused(err);
    throw new HttpError(403, (m) => m.noEventAccess);
  }
}

/** The songs of the event's agenda with all their arrangements and files. */
export async function readAgendaSongs(
  ctx: ChurchToolsContext,
  eventId: number,
  event: RawEvent | null,
): Promise<Cached<unknown>> {
  const key = `${SONGS}${await audienceKey(ctx, eventId, event)}`;
  return cached(key, () => ctx.client.get<unknown>(`/events/${eventId}/agenda/songs`), { userId: ctx.user.id });
}

/** Changes whenever the file does; empty if ChurchTools sent no date. */
export function fileVersion(rawFile: Raw): string {
  const meta = isObject(rawFile.meta) ? rawFile.meta : {};
  return [meta.modifiedDate, meta.createdDate].find((d): d is string => typeof d === 'string' && d !== '') ?? '';
}

/**
 * The content of a song file: downloaded once per version. `version` is from songs the user has read (`fileVersion`),
 * which is what allows the user to have the file. `download` must throw if it did not get the real file.
 */
export async function readSongFile(
  fileUrl: string,
  version: string,
  download: () => Promise<Uint8Array>,
): Promise<Uint8Array> {
  return (await cached(`file:${version}:${fileUrl}`, download, { refreshMs: version ? Infinity : REFRESH_MS })).value;
}

/** The version of a file in the songs the user has read lately, null if it is in none of them. */
export function knownFileVersion(userId: number, fileUrl: string): string | null {
  for (const songs of readBy<unknown>(SONGS, userId, ACCESS_TTL_MS)) {
    for (const song of asArray(songs)) {
      for (const arrangement of asArray(song.arrangements)) {
        const file = asArray(arrangement.files).find((f) => f.fileUrl === fileUrl);
        if (file) return fileVersion(file);
      }
    }
  }
  return null;
}

/** Files of songs were changed through this app: everybody gets them with the next request. */
export const songFilesChanged = (): void => markChanged(SONGS);
