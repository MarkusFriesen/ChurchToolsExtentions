"use client";

import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { colors } from "@/theme";
import { tourMark } from "@/lib/client/tourSteps";
import { useT } from "@/i18n/client";
import { BAR_FADE, BAR_MOTION } from "./barMotion";

interface SongTitleButtonProps {
  /** Title of the song on screen; missing while there is none. */
  songTitle?: string;
  eventName?: string;
  subtitle: string;
  hasSongs: boolean;
  fullScreen: boolean;
  onOpen: (anchor: HTMLElement) => void;
}

/** The song on screen in the top bar; opens the song list. In full screen only the title stays. */
export default function SongTitleButton(props: SongTitleButtonProps) {
  const { songTitle, eventName, subtitle, hasSongs, fullScreen, onOpen } = props;
  const { live: { setlist: t } } = useT();

  return (
    <ButtonBase
      {...tourMark("song-title")}
      onClick={(e) => onOpen(e.currentTarget)}
      disabled={!hasSongs}
      aria-haspopup="menu"
      aria-label={t.chooseSong(songTitle ?? "", subtitle)}
      sx={{
        flex: 1,
        minWidth: 0,
        justifyContent: "flex-start",
        textAlign: "left",
        borderRadius: "10px",
        px: 1,
        py: fullScreen ? 0 : 0.5,
        gap: 0.5,
        transition: `padding ${BAR_MOTION}`,
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography component="h1" sx={{ fontWeight: 700, fontSize: { xs: "1rem", sm: "1.1rem" } }} noWrap>
          {songTitle ?? eventName ?? "Live"}
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          noWrap
          aria-hidden={fullScreen || undefined}
          sx={{
            fontSize: "0.8rem",
            lineHeight: 1.43,
            maxHeight: fullScreen ? 0 : "1.43em",
            opacity: fullScreen ? 0 : 1,
            transition: `max-height ${BAR_MOTION}, opacity ${BAR_FADE}`,
          }}
        >
          {subtitle || "\u00a0"}
        </Typography>
      </Box>
      {hasSongs && (
        <ExpandMoreIcon
          sx={{
            color: colors.onSurfaceVariant,
            flexShrink: 0,
            opacity: fullScreen ? 0 : 1,
            transition: `opacity ${BAR_FADE}`,
          }}
        />
      )}
    </ButtonBase>
  );
}
