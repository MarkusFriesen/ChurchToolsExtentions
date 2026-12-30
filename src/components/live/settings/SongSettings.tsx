"use client";

import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Popover from "@mui/material/Popover";
import LanguageSelect from "@/components/LanguageSelect";
import TourButton from "@/components/tour/TourButton";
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
 * sync, the footswitch test and, last, the guided tour.
 */
export default function SongSettings(props: SongSettingsProps) {
  const { anchorEl, song, sheet, editHref, textSize, sync, onSyncChange, onTestFootswitch, onClose } = props;
  const { common, tour, live: { settings: t } } = useT();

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
        <LanguageSelect fullWidth />
      </MenuSection>
      <Divider />
      <TextSizeSection {...textSize} />
      <Divider />
      <SyncSection sync={sync} onChange={onSyncChange} />
      <Divider />
      <MenuSection title={t.footswitch}>
        <Button variant="outlined" size="small" onClick={onTestFootswitch}>{t.testFootswitch}</Button>
      </MenuSection>
      <Divider />
      <MenuSection title={tour.name}>
        <TourButton size="small" onStart={onClose} />
      </MenuSection>
    </Popover>
  );
}
