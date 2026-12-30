import type { LiveSetlist, LiveSong, OfflineCopy } from '@/lib/liveTypes';
import { REFRESH_MS } from '../ctCache';
import { HttpError } from '../http';
import { loadLiveSongs } from '../live';
import type { ChurchSource } from '../source/types';
import { canWriteSnapshots, readSnapshot, toOfflineCopy, writeSnapshot } from './snapshots';

/**
 * A chord sheet that could not be loaded now is taken from the copy made before, if that has it. If the sheet of
 * another arrangement was found instead, only that of the planned one is better.
 */
function keepEarlierSheet(song: LiveSong, earlier: LiveSong[]): LiveSong {
  const instead = song.chordPro?.plannedFailed;
  if (song.chordProStatus !== 'failed' && !instead) return song;
  const known = earlier.find((s) =>
    s.songId === song.songId && s.arrangementId === song.arrangementId && s.chordProStatus === 'ok'
    && !(instead && (s.chordPro?.otherArrangement || s.chordPro?.plannedFailed)));
  return known ? { ...song, chordPro: known.chordPro, chordProStatus: 'ok' } : song;
}

/** Saves an event with all its chord sheets on this computer, for the offline hub. */
export async function prepareOffline(source: ChurchSource, eventId: number): Promise<OfflineCopy> {
  if (!(await canWriteSnapshots())) throw new HttpError(500, (m) => m.hubDirNotWritable);
  const start = Date.now();
  // throws if ChurchTools does not answer; getService says only that it has no event then
  await source.requireServiceAccess(eventId);
  const service = await source.getService(eventId);
  if (!service) throw new HttpError(403, (m) => m.noEventAccess);
  // no permissions: nothing can be edited in the hub
  const { songs, at } = await loadLiveSongs(source, eventId, null);
  // the last known state, as ChurchTools does not answer: no newer than the copy that is there
  if (at < start - REFRESH_MS) throw new HttpError(502, (m) => m.churchToolsUnreachable);
  if (!songs.length) throw new HttpError(404, (m) => m.noAgenda);
  const { name, startDate, endDate } = service;
  const earlier = (await readSnapshot(eventId))?.setlist.songs ?? [];
  const setlist: LiveSetlist = {
    event: { id: eventId, name, startDate, endDate },
    songs: songs.map((song) => keepEarlierSheet(song, earlier)),
    fetchedAt: new Date(at).toISOString(),
  };
  return toOfflineCopy(await writeSnapshot(setlist));
}
