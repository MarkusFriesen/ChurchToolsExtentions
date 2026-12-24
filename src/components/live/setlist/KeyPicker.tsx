"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Popover from "@mui/material/Popover";
import ToggleButton from "@mui/material/ToggleButton";
import Typography from "@mui/material/Typography";
import { keyName, mod12 } from "@/lib/chordpro/music";
import type { KeySettings, PreparedSong, ResolvedKeys } from "@/lib/chordpro/sheet";
import { colors } from "@/theme";
import { useT } from "@/i18n/client";

interface KeyPickerProps {
  anchorEl: HTMLElement | null;
  prepared: PreparedSong;
  keys: ResolvedKeys;
  /** True when the device has its own choice for this song (else the default is shown). */
  customized: boolean;
  onChange: (settings: KeySettings) => void;
  onReset: () => void;
  onClose: () => void;
}

const cell = {
  minWidth: 0,
  px: 0.5,
  py: 0.6,
  display: "flex",
  flexDirection: "column",
  gap: 0.25,
  lineHeight: 1.1,
  borderRadius: "10px !important",
  border: `1px solid ${colors.outlineVariant} !important`,
  textTransform: "none",
  color: colors.onSurface,
  "&.Mui-selected, &.Mui-selected:hover": {
    bgcolor: colors.primary,
    color: "#fff",
    borderColor: `${colors.primary} !important`,
  },
} as const;

/**
 * The key picker, opened from the "Tonart" button of a song: twelve keys, the chords move into the chosen one at
 * once. The choice is kept per song on this device.
 */
export default function KeyPicker(props: KeyPickerProps) {
  const { anchorEl, prepared, keys, customized, onChange, onReset, onClose } = props;
  const t = useT().live.keyPicker;
  const german = prepared.german;
  const name = (root: number) => keyName({ root, minor: keys.key.minor }, german);
  const marker = (root: number) => {
    if (prepared.plannedKey && mod12(prepared.plannedKey.root) === root) return t.planned;
    if (prepared.fileKey && mod12(prepared.fileKey.root) === root) return t.file;
    return "";
  };

  return (
    <Popover
      open={!!anchorEl}
      anchorEl={anchorEl}
      onClose={onClose}
      disableRestoreFocus
      disableEnforceFocus
      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      transformOrigin={{ vertical: "top", horizontal: "left" }}
      slotProps={{ paper: { sx: { p: 1.5, mt: 0.5, width: 320, maxWidth: "calc(100vw - 16px)", border: `1px solid ${colors.outlineVariant}` } } }}
    >
      <Typography variant="subtitle2" component="h3" id="key-picker-label" sx={{ mb: 1 }}>
        {t.title}
      </Typography>
      <Box role="group" aria-labelledby="key-picker-label" sx={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 0.75 }}>
        {Array.from({ length: 12 }, (_, root) => {
          const mark = marker(root);
          return (
            <ToggleButton
              key={root}
              value={root}
              selected={keys.key.root === root}
              onChange={() => onChange({ key: root })}
              sx={cell}
              aria-label={t.keyLabel(name(root), mark)}
            >
              <Box component="span" sx={{ fontWeight: 700, fontSize: "1.05rem" }}>{name(root)}</Box>
              <Box component="span" sx={{ fontSize: "0.65rem", minHeight: "0.8rem", opacity: 0.8 }}>{mark}</Box>
            </ToggleButton>
          );
        })}
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mt: 1.5, gap: 1 }}>
        <Typography variant="caption" color="text.secondary">{t.deviceOnly}</Typography>
        <Button size="small" onClick={onReset} disabled={!customized}>{t.reset}</Button>
      </Box>
    </Popover>
  );
}
