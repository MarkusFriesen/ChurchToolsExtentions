// Places of songs as the devices tell each other (Live sync), looked up in the setlist of this device.

import type { LiveSong, LiveSyncPeer, LiveSyncPosition, LiveSyncView } from "@/lib/liveTypes";
import { toWire, type SongLines, type SongPlace } from "./pages";

/** Another device in sync, with what it sees. */
export interface PeerView { name: string; view: LiveSyncView }

/** A place of a song as it is sent to the others. */
export function positionOf(song: LiveSong, index: number, lines: SongLines, place: SongPlace): LiveSyncPosition {
  return { position: song.position, songId: song.songId, index, ...toWire(lines, place) };
}

/** The song another device means; its setlist may be an older or newer one. -1: not in this setlist. */
export function findSong(songs: LiveSong[], pos: LiveSyncPosition): number {
  const exact = songs.findIndex((s) => s.position === pos.position && s.songId === pos.songId);
  if (exact >= 0) return exact;
  const sameSong = songs.findIndex((s) => s.songId === pos.songId);
  if (sameSong >= 0) return sameSong;
  return pos.index < songs.length ? pos.index : -1;
}

/** Whether a device reported what it sees of this song (not of another one). */
export const isViewOf = (view: LiveSyncView, song: LiveSong | undefined) =>
  !!song && view.position === song.position && view.songId === song.songId;

/** The other devices that show the given song and report what they see. */
export const peersAt = (peers: LiveSyncPeer[], song: LiveSong | undefined): PeerView[] =>
  peers.flatMap(({ name, view }) => (view && isViewOf(view, song) ? [{ name, view }] : []));
