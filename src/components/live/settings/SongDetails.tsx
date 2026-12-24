"use client";

import Link from "next/link";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import type { SongSheet } from "@/hooks/live/useSongKeys";
import { keyName } from "@/lib/chordpro/music";
import { songTempo } from "@/lib/client/songTempo";
import type { LiveSong } from "@/lib/liveTypes";
import { useT } from "@/i18n/client";
import DetailRow from "./DetailRow";
import MenuSection from "./MenuSection";

interface SongDetailsProps {
  song: LiveSong;
  sheet: SongSheet | null;
  /** Address of the editor for the song's ChordPro file; null when the user may not edit it (or is offline). */
  editHref: string | null;
}

/** What is known of the song on screen: title, authors, arrangement, key and capo, tempo, copyright. */
export default function SongDetails({ song, sheet, editHref }: SongDetailsProps) {
  const { live: { settings: t } } = useT();
  const prepared = sheet?.prepared ?? null;
  const keys = sheet?.keys ?? null;
  const meta = prepared?.song.meta;
  const german = prepared?.german ?? false;
  const authors = [...new Set([...(meta?.artists ?? []), ...(meta?.composers ?? []), ...(meta?.lyricists ?? [])])];
  const { tempo, time } = songTempo(song, prepared);
  const key = keys ? keyName(keys.key, german) : song.key;

  return (
    <MenuSection title={t.song}>
      <Typography sx={{ fontWeight: 700, fontSize: "1.1rem", lineHeight: 1.25 }}>{meta?.title || song.title}</Typography>
      {meta?.subtitles.map((s) => <Typography key={s} variant="body2" color="text.secondary">{s}</Typography>)}
      {authors.length > 0 && <Typography variant="body2" color="text.secondary">{authors.join(", ")}</Typography>}
      <Box
        component="dl"
        sx={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 2, rowGap: 0.5, mt: 1.5, mb: 0 }}
      >
        {song.arrangement && <DetailRow label={t.arrangement}>{song.arrangement}</DetailRow>}
        {song.chordPro?.otherArrangement && (
          <DetailRow label={t.chordsFrom}>{t.quoted(song.chordPro.arrangement)}</DetailRow>
        )}
        {key && <DetailRow label={t.key}>{key}</DetailRow>}
        {keys && keys.capo > 0 && (
          <DetailRow label={t.capo}>{t.capoSounds(keys.capo, keyName(keys.songKey, german))}</DetailRow>
        )}
        {tempo && <DetailRow label={t.tempo}>{tempo} BPM</DetailRow>}
        {time && <DetailRow label={t.time}>{time}</DetailRow>}
        {meta?.album && <DetailRow label={t.album}>{meta.album}{meta.year ? ` (${meta.year})` : ""}</DetailRow>}
        {meta?.copyright && <DetailRow label={t.copyright}>{meta.copyright.replace(/^©\s*/, "")}</DetailRow>}
        {meta?.ccli && <DetailRow label={t.ccli}>{meta.ccli}</DetailRow>}
      </Box>
      {editHref && (
        <Button
          component={Link}
          href={editHref}
          variant="outlined"
          size="small"
          startIcon={<EditOutlinedIcon />}
          sx={{ mt: 2 }}
        >
          {t.editChords}
        </Button>
      )}
    </MenuSection>
  );
}
