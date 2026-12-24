"use client";

import Box from "@mui/material/Box";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import type { LiveSong } from "@/lib/liveTypes";
import { colors } from "@/theme";
import { useT } from "@/i18n/client";

interface SongNavProps {
  songs: LiveSong[];
  songIndex: number;
  /** Out of the way in full screen. */
  hidden: boolean;
  onJump: (index: number) => void;
}

/** The bottom bar: arrows to the previous and next song, and a dot for each song. */
export default function SongNav({ songs, songIndex, hidden, onJump }: SongNavProps) {
  const { live: { setlist: t } } = useT();

  return (
    <Collapse in={!hidden} sx={{ flexShrink: 0 }}>
      <Box
        component="nav"
        aria-label={t.browseSongs}
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: `1px solid ${colors.outlineVariant}`,
          bgcolor: colors.surfaceLow,
          px: 0.5,
          pb: "env(safe-area-inset-bottom)",
        }}
      >
        <IconButton onClick={() => onJump(songIndex - 1)} disabled={songIndex === 0} aria-label={t.previousSong}>
          <ChevronLeftIcon />
        </IconButton>
        <Box sx={{ display: "flex", gap: 0.75, alignItems: "center" }} aria-hidden>
          {songs.map((s, i) => (
            <Box
              key={i}
              onClick={() => onJump(i)}
              title={s.title}
              sx={{
                width: i === songIndex ? 18 : 8,
                height: 8,
                borderRadius: 4,
                bgcolor: i === songIndex ? colors.accent : colors.outlineVariant,
                transition: "width 150ms",
                cursor: "pointer",
              }}
            />
          ))}
        </Box>
        <IconButton
          onClick={() => onJump(songIndex + 1)}
          disabled={songIndex >= songs.length - 1}
          aria-label={t.nextSong}
        >
          <ChevronRightIcon />
        </IconButton>
      </Box>
    </Collapse>
  );
}
