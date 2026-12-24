"use client";

import { format } from "date-fns";
import { songTempo } from "@/lib/client/songTempo";
import type { LiveSetlist } from "@/lib/liveTypes";
import { useI18n } from "@/i18n/client";
import type { GroupSync } from "./useGroupSync";
import type { SongSheet } from "./useSongKeys";

interface Options {
  setlist: LiveSetlist | null;
  songIndex: number;
  sheet?: SongSheet;
  syncOn: boolean;
  group: Pick<GroupSync, "status" | "peers">;
}

/** The second line of the top bar: number, page sync, tempo and time of the song, name and date of the event. */
export function useSongSubtitle({ setlist, songIndex, sheet, syncOn, group }: Options): string {
  const { t: { live: { setlist: t, dateFormats } }, dateLocale } = useI18n();
  if (!setlist) return syncOn ? t.syncConnecting : "";
  const { songs, event } = setlist;
  const song = songs[songIndex];
  const { tempo, time } = song ? songTempo(song, sheet?.prepared ?? null) : { tempo: "", time: "" };
  const date = event.startDate ? new Date(event.startDate) : null;

  let syncText = null;
  if (syncOn && group.status !== "live") syncText = t.syncConnecting;
  else if (syncOn) syncText = group.peers.length ? t.inSyncWith(group.peers.length) : t.inSync;

  return [
    songs.length ? t.songOf(songIndex + 1, songs.length) : null,
    syncText,
    tempo ? `${tempo} BPM` : null,
    time ? t.time(time) : null,
    event.name,
    date && !Number.isNaN(date.getTime()) ? format(date, dateFormats.event, { locale: dateLocale }) : null,
  ].filter(Boolean).join(" · ");
}
