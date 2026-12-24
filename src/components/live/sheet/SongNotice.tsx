"use client";

import Alert from "@mui/material/Alert";
import type { LiveSong } from "@/lib/liveTypes";
import { useT } from "@/i18n/client";

/** Shown instead of the chord sheet of a song that has none. */
export default function SongNotice({ song }: { song: LiveSong }) {
  const { live: { setlist: t } } = useT();
  if (song.chordProStatus === "failed") return <Alert severity="warning">{t.chordProFailed}</Alert>;
  return <Alert severity="info">{t.noChordPro(song.arrangement || null)}</Alert>;
}
