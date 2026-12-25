import type { LiveSetlist, LiveSong, OfflineCopy } from '@/lib/liveTypes';
import type { ChurchToolsContext } from '../auth';
import { HttpError } from '../http';
import { loadLiveSongs, toLiveEvent } from '../live';
import { readEvent } from '../serviceData';
import { canWriteSnapshots, readSnapshot, toOfflineCopy, writeSnapshot } from './snapshots';

/** A chord sheet that could not be loaded now is taken from the copy made before, if that has it. */
function keepEarlierSheet(song: LiveSong, earlier: LiveSong[]): LiveSong {
  if (song.chordProStatus !== 'failed') return song;
  const known = earlier.find((s) =>
    s.songId === song.songId && s.arrangementId === song.arrangementId && s.chordProStatus === 'ok');
  return known ? { ...song, chordPro: known.chordPro, chordProStatus: 'ok' } : song;
}

/** Saves an event with all its chord sheets on this computer, for the offline hub. */
export async function prepareOffline(ctx: ChurchToolsContext, eventId: number): Promise<OfflineCopy> {
  if (!(await canWriteSnapshots())) throw new HttpError(500, (m) => m.hubDirNotWritable);
  const rawEvent = await readEvent(ctx, eventId);
  if (!rawEvent) throw new HttpError(403, (m) => m.noEventAccess);
  // no permissions: nothing can be edited without ChurchTools
  const { songs, at } = await loadLiveSongs(ctx, eventId, rawEvent, null);
  if (!songs.length) throw new HttpError(404, (m) => m.noAgenda);
  const { id, name, startDate, endDate } = toLiveEvent(rawEvent);
  const earlier = (await readSnapshot(eventId))?.setlist.songs ?? [];
  const setlist: LiveSetlist = {
    event: { id, name, startDate, endDate },
    songs: songs.map((song) => keepEarlierSheet(song, earlier)),
    fetchedAt: new Date(at).toISOString(),
  };
  return toOfflineCopy(await writeSnapshot(setlist));
}
