import type { PreparedSong } from "@/lib/chordpro/sheet";
import type { LiveSong } from "@/lib/liveTypes";

/** Tempo and time of a song: from its ChordPro file, else from ChurchTools. */
export function songTempo(song: LiveSong, prepared: PreparedSong | null) {
  const meta = prepared?.song.meta;
  return {
    tempo: meta?.tempo || (song.bpm ? String(song.bpm) : ""),
    time: meta?.time || song.beat || "",
  };
}
