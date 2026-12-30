import type { LiveSetlist, LiveSong, OfflineCopy } from '@/lib/liveTypes';
import { HttpError } from '../http';
import { loadLiveSongs } from '../live';
import type { ChurchSource } from '../source/types';
import { canWriteSnapshots, readSnapshot, toOfflineCopy, writeSnapshot } from './snapshots';

/** A chord sheet that could not be loaded now is taken from the copy made before, if that has it. */
function keepEarlierSheet(song: LiveSong, earlier: LiveSong[]): LiveSong {
  if (song.chordProStatus !== 'failed') return song;
  const known = earlier.find((s) =>
    s.songId === song.songId && s.arrangementId === song.arrangementId && s.chordProStatus === 'ok');
  return known ? { ...song, chordPro: known.chordPro, chordProStatus: 'ok' } : song;
}

/** Saves an event with all its chord sheets on this computer, for the offline hub. */
export async function prepareOffline(source: ChurchSource, eventId: number): Promise<OfflineCopy> {
  if (!(await canWriteSnapshots())) throw new HttpError(500, (m) => m.hubDirNotWritable);
  const service = await source.getService(eventId);
  if (!service) throw new HttpError(403, (m) => m.noEventAccess);
  // no permissions: nothing can be edited in the hub
  const { songs, at } = await loadLiveSongs(source, eventId, null);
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
