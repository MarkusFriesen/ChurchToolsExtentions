"use client";

import Link from "next/link";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Toolbar from "@mui/material/Toolbar";
import Tooltip from "@mui/material/Tooltip";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SettingsIcon from "@mui/icons-material/Settings";
import type { SongSheet } from "@/hooks/live/useSongKeys";
import type { LiveSong } from "@/lib/liveTypes";
import { tourMark } from "@/lib/client/tourSteps";
import { useT } from "@/i18n/client";
import { BAR_MOTION, barItem } from "./barMotion";
import KeyButton from "./KeyButton";
import SongTitleButton from "./SongTitleButton";

interface LiveTopBarProps {
  /** The song on screen; missing while there is none. */
  song?: LiveSong;
  sheet?: SongSheet;
  eventName?: string;
  subtitle: string;
  fullScreen: boolean;
  /** The user may edit chord sheets of this event: the tour says that the settings lead to the editor. */
  canEdit: boolean;
  onOpenSongs: (anchor: HTMLElement) => void;
  onOpenKey: (anchor: HTMLElement) => void;
  onOpenSettings: (anchor: HTMLElement) => void;
}

/** In full screen the bar fades to transparent and shrinks to the song title: buttons, subtitle and line go. */
export default function LiveTopBar(props: LiveTopBarProps) {
  const { song, sheet, eventName, subtitle, fullScreen, canEdit, onOpenSongs, onOpenKey, onOpenSettings } = props;
  const { live: { setlist: t } } = useT();

  return (
    <AppBar
      position="static"
      sx={{
        flexShrink: 0,
        transition: `background-color ${BAR_MOTION}, border-color ${BAR_MOTION}`,
        ...(fullScreen && {
          backgroundColor: "transparent",
          borderBottomColor: "transparent",
        }),
        "@media (prefers-reduced-motion: reduce)": { transition: "none", "& *": { transition: "none !important" } },
      }}
    >
      <Toolbar
        sx={{
          minHeight: "0 !important",
          height: fullScreen ? 36 : { xs: 56, sm: 64 },
          transition: `height ${BAR_MOTION}`,
          gap: fullScreen ? 0 : 0.5,
          px: { xs: 0.5, sm: 1.5 },
        }}
      >
        <Box sx={barItem(fullScreen)} inert={fullScreen}>
          <Tooltip title={t.backToEvents}>
            <IconButton component={Link} href="/live" aria-label={t.backToEvents}>
              <ArrowBackIcon />
            </IconButton>
          </Tooltip>
        </Box>
        <SongTitleButton
          songTitle={song?.title}
          eventName={eventName}
          subtitle={subtitle}
          hasSongs={!!song}
          fullScreen={fullScreen}
          onOpen={onOpenSongs}
        />
        {sheet?.prepared && sheet.keys && (
          <Box sx={barItem(fullScreen)} inert={fullScreen}>
            <KeyButton prepared={sheet.prepared} keys={sheet.keys} onOpen={onOpenKey} />
          </Box>
        )}
        <Box {...(canEdit ? tourMark("song-edit") : undefined)} sx={barItem(fullScreen)} inert={fullScreen}>
          <Tooltip title={t.settings}>
            <IconButton
              {...tourMark("song-settings")}
              onClick={(e) => onOpenSettings(e.currentTarget)}
              aria-label={t.settingsLabel}
              aria-haspopup="dialog"
            >
              <SettingsIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </Toolbar>
    </AppBar>
  );
}
