// Places of songs as the devices tell each other (Live sync), looked up in the setlist of this device, and what the
// devices see of the song there.

import type { LiveSong, LiveSyncPeer, LiveSyncPosition, LiveSyncView } from "@/lib/liveTypes";
import { expectedRange, toWire, viewBounds, type SongLines, type SongPlace } from "./pages";

/** Another device in sync, with what it sees. */
export interface PeerView { name: string; view: LiveSyncView }

/** A place of a song as it is sent to the others. */
export function positionOf(song: LiveSong, index: number, lines: SongLines, place: SongPlace): LiveSyncPosition {
  return { position: song.position, songId: song.songId, index, ...toWire(lines, place) };
}

/** The song another device means; its setlist may be an older or newer one. -1: not in this setlist. */
export function findSong(
  songs: LiveSong[], pos: Pick<LiveSyncPosition, "position" | "songId"> & { index?: number },
): number {
  const exact = songs.findIndex((s) => s.position === pos.position && s.songId === pos.songId);
  if (exact >= 0) return exact;
  const sameSong = songs.findIndex((s) => s.songId === pos.songId);
  if (sameSong >= 0) return sameSong;
  return pos.index !== undefined && pos.index < songs.length ? pos.index : -1;
}

/** What the devices (but `except`) will see once they have followed to a place of a song; `key`: its placeKey. */
export function expectViews(
  peers: LiveSyncPeer[], { position, songId }: LiveSong, count: number, place: SongPlace, key: string, except?: string,
): LiveSyncPeer[] {
  return peers.map((p) => {
    if (!p.view || p.id === except) return p;
    return { ...p, view: { position, songId, ...expectedRange(p.view, count, place), place: key } };
  });
}

/** Whether a device reported what it sees of this song (not of another one). */
export const isViewOf = (view: LiveSyncView, song: LiveSong | undefined) =>
  !!song && view.position === song.position && view.songId === song.songId;

/** The other devices that show the given song and report what they see. */
export const peersAt = (peers: LiveSyncPeer[], song: LiveSong | undefined): PeerView[] =>
  peers.flatMap(({ name, view }) => (view && isViewOf(view, song) ? [{ name, view }] : []));

/**
 * This device's view of the song next to those of the others. `bounds`: where others see less. `held`: somebody has not
 * seen the end of the song yet, so a swipe to the next song turns the page for the group instead.
 */
export function compareViews(own: LiveSyncView | null, peers: LiveSyncPeer[], song: LiveSong | undefined) {
  const others = peersAt(peers, song);
  if (!own || !isViewOf(own, song) || !others.length) return { held: false, bounds: null };
  return { held: !own.atEnd || others.some((o) => !o.view.atEnd), bounds: viewBounds(own, others) };
}
