"use client";

import type { Ref } from "react";
import Box from "@mui/material/Box";
import type { SongSheet } from "@/hooks/live/useSongKeys";
import type { viewBounds } from "@/lib/client/liveSync/pages";
import type { LiveSong } from "@/lib/liveTypes";
import { colors } from "@/theme";
import { useT } from "@/i18n/client";
import ChordSheet from "../sheet/ChordSheet";
import { FitColumns } from "../sheet/FitColumns";
import SongNotice from "../sheet/SongNotice";
import { ViewBounds } from "../sheet/ViewBounds";

interface SongSlideProps {
  ref: Ref<HTMLDivElement>;
  song: LiveSong;
  sheet: SongSheet;
  index: number;
  count: number;
  onScreen: boolean;
  viewport: { w: number; h: number };
  textSize: number;
  /** Where others in sync see less of this song. */
  bounds: ReturnType<typeof viewBounds> | null;
  onScroll: () => void;
}

/** One song of the strip, as wide as the screen; scrolls down if it is longer. */
export default function SongSlide(props: SongSlideProps) {
  const { ref, song, sheet, index, count, onScreen, viewport, textSize, bounds, onScroll } = props;
  const { live: { setlist: t } } = useT();
  const pad = viewport.w >= 600 ? 32 : 16;

  return (
    <Box
      ref={ref}
      onScroll={onScroll}
      role="group"
      aria-roledescription={t.songRole}
      aria-label={t.songSlide(index + 1, count, song.title)}
      aria-hidden={onScreen ? undefined : true}
      sx={{
        flex: "0 0 auto",
        width: viewport.w,
        height: "100%",
        overflowY: "auto",
        overscrollBehaviorY: "contain",
        scrollSnapAlign: "start",
        scrollSnapStop: "always",
        borderRight: index < count - 1 ? `1px solid ${colors.outlineVariant}` : "none",
        boxSizing: "border-box",
        px: `${pad}px`,
      }}
    >
      <Box sx={{ position: "relative", "--sheet-size": `${textSize}px` }}>
        <FitColumns
          textSize={textSize}
          width={viewport.w - 2 * pad}
          height={viewport.h}
          layoutKey={`${sheet.prepared ? 1 : 0}:${sheet.keys?.key ?? ""}`}
        >
          <ChordSheet
            prepared={sheet.prepared}
            keys={sheet.keys}
            notice={song.chordProStatus === "ok" ? undefined : <SongNotice song={song} />}
          />
        </FitColumns>
        {bounds && <ViewBounds upper={bounds.upper} lower={bounds.lower} />}
      </Box>
    </Box>
  );
}
