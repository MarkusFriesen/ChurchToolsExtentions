"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TuneIcon from "@mui/icons-material/Tune";
import { keyName } from "@/lib/chordpro/music";
import type { PreparedSong, ResolvedKeys } from "@/lib/chordpro/sheet";
import { colors } from "@/theme";
import { tourMark } from "@/lib/client/tourSteps";
import { useT } from "@/i18n/client";

interface KeyButtonProps {
  prepared: PreparedSong;
  keys: ResolvedKeys;
  onOpen: (anchor: HTMLElement) => void;
}

/** Shows the key and capo of the song on screen and opens the key picker. */
export default function KeyButton({ prepared, keys, onOpen }: KeyButtonProps) {
  const { live: { setlist: t } } = useT();
  const key = keyName(keys.key, prepared.german);
  const { capo } = keys;

  return (
    <Button
      {...tourMark("key")}
      variant="outlined"
      size="small"
      startIcon={<TuneIcon />}
      onClick={(e) => onOpen(e.currentTarget)}
      aria-haspopup="dialog"
      aria-label={t.changeKey(key, capo)}
      sx={{ flexShrink: 0, borderRadius: "8px", whiteSpace: "nowrap", minWidth: 0 }}
    >
      <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>{t.keyButton}</Box>
      {key}
      {capo > 0 && (
        // the chords as shown, played with this capo, sound in the song's key
        <Box component="span" sx={{ fontWeight: 400, ml: 0.75, color: colors.onSurfaceVariant }}>{t.capo(capo)}</Box>
      )}
    </Button>
  );
}
