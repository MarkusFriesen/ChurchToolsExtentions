import type { ChurchToolsContext } from '../../auth';
import type { RawEvent } from '../../churchtools';
import { isRateLimited, type Cached } from '../../ctCache';
import { displayName, downloadChurchToolsFile, resolveChurchToolsUrl } from '../../download';
import { getStatus } from '../../errors';
import { requireSongAccess } from '../../songs/access';
import type { ChurchSource, Dated } from '../types';
import { listChordSheets, openChordSheet, saveChordSheet } from './chordSheets';
import { num, toAgenda, toService, toSongs } from './mappers';
import {
  audienceKey,
  knownFileVersion,
  readAgenda,
  readAgendaSongs,
  readEvent,
  readEvents,
  readSongFile,
  requireEventAccess,
} from './serviceData';

/** The answer in the types of the source; null if ChurchTools has none (404: the event has no agenda). */
async function mapped<T>(answer: Promise<Cached<unknown>>, map: (raw: unknown) => T): Promise<Dated<T> | null> {
  try {
    const { value, at } = await answer;
    return { value: map(value), at };
  } catch (err) {
    if (getStatus(err) === 404) return null;
    throw err;
  }
}

/** ChurchTools as the source of services and songs, read with the login of the user in `ctx`. */
export function churchToolsSource(ctx: ChurchToolsContext): ChurchSource {
  const { client, jar, user } = ctx;

  /** The events this request has read: who shares an agenda depends on them (see serviceData.ts). */
  const events = new Map<number, Promise<RawEvent | null>>();
  function eventOf(id: number): Promise<RawEvent | null> {
    let event = events.get(id);
    if (!event) events.set(id, (event = readEvent(ctx, id)));
    return event;
  }

  return {
    async listServices(from, to) {
      const listed = await readEvents(ctx, from, to);
      for (const event of listed) events.set(num(event.id), Promise.resolve(event));
      return listed.map(toService);
    },
    async getService(id) {
      const event = await eventOf(id);
      return event && toService(event);
    },
    requireServiceAccess: (id) => requireEventAccess(ctx, id),
    getAgenda: async (id) => mapped(readAgenda(ctx, id, await eventOf(id)), toAgenda),
    getAgendaSongs: async (id) => mapped(readAgendaSongs(ctx, id, await eventOf(id)), toSongs),
    sharingKey: async (id) => audienceKey(ctx, id, await eventOf(id)),
    isBusy: isRateLimited,

    fileName: (fileUrl) => displayName(resolveChurchToolsUrl(fileUrl)),
    async readFile({ name, fileUrl, version }, { check, ...options } = {}) {
      const download = async () => {
        const { bytes } = await downloadChurchToolsFile(jar, resolveChurchToolsUrl(fileUrl), { name, ...options });
        check?.(bytes);
        return bytes;
      };
      const known = version ?? knownFileVersion(user.id, fileUrl);
      // not in the songs the user has read: ChurchTools decides whether the user may have it, so it is not cached
      return known === null ? download() : readSongFile(fileUrl, known, download);
    },

    songPermissions: () => requireSongAccess(client, user),

    listChordSheets: async (q) => listChordSheets(q, await requireSongAccess(client, user)),
    openChordSheet: async (ref) => openChordSheet(client, jar, ref, await requireSongAccess(client, user)),
    saveChordSheet: async (request) => saveChordSheet(client, jar, request, await requireSongAccess(client, user)),
  };
}
