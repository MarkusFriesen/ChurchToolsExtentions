"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Popover from "@mui/material/Popover";
import InfoTip from "@/components/InfoTip";
import LanguageSelect from "@/components/LanguageSelect";
import type { SongSheet } from "@/hooks/live/useSongKeys";
import type { TextSize } from "@/hooks/live/useTextSize";
import type { LiveSong } from "@/lib/liveTypes";
import { colors } from "@/theme";
import { useT } from "@/i18n/client";
import MenuSection from "./MenuSection";
import SongDetails from "./SongDetails";
import SyncSection, { type SyncInfo } from "./SyncSection";
import TextSizeSection from "./TextSizeSection";

interface SongSettingsProps {
  /** Null: closed. */
  anchorEl: HTMLElement | null;
  song: LiveSong | null;
  sheet: SongSheet | null;
  editHref: string | null;
  textSize: TextSize;
  sync: SyncInfo;
  onSyncChange: (on: boolean) => void;
  /** Opens the footswitch test (FootswitchTest). */
  onTestFootswitch: () => void;
  onClose: () => void;
}

const PAPER_SX = {
  mt: 0.5,
  width: 340,
  maxWidth: "calc(100vw - 16px)",
  border: `1px solid ${colors.outlineVariant}`,
};

/**
 * The settings menu of the song view: the details of the song on screen, then the language, the text size, the page
 * sync and, last, the footswitch test.
 */
export default function SongSettings(props: SongSettingsProps) {
  const { anchorEl, song, sheet, editHref, textSize, sync, onSyncChange, onTestFootswitch, onClose } = props;
  const { common, live: { settings: t } } = useT();

  return (
    <Popover
      open={!!anchorEl}
      anchorEl={anchorEl}
      onClose={onClose}
      disableRestoreFocus
      disableEnforceFocus
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      transformOrigin={{ vertical: "top", horizontal: "right" }}
      slotProps={{ paper: { sx: PAPER_SX } }}
    >
      {song && (
        <>
          <SongDetails song={song} sheet={sheet} editHref={editHref} />
          <Divider />
        </>
      )}
      <MenuSection title={common.language}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 1 }}>
          <LanguageSelect fullWidth hideHint />
          <InfoTip label={t.about(common.language)} text={common.languageHint} />
        </Box>
      </MenuSection>
      <Divider />
      <TextSizeSection {...textSize} />
      <Divider />
      <SyncSection sync={sync} onChange={onSyncChange} />
      <Divider />
      <MenuSection title={t.footswitch}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <Button variant="outlined" size="small" onClick={onTestFootswitch}>{t.testFootswitch}</Button>
          <InfoTip label={t.about(t.testFootswitch)} text={t.footswitchHint} />
        </Box>
      </MenuSection>
    </Popover>
  );
}
