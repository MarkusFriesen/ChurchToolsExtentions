"use client";

import { useState } from "react";
import Box from "@mui/material/Box";
import Collapse from "@mui/material/Collapse";
import Typography from "@mui/material/Typography";
import SectionProgress from "@/components/hub/SectionProgress";
import { EASE_OUT, PULSE, REDUCED_MOTION } from "@/components/motion";
import { useNowPlaying } from "@/hooks/hub/useNowPlaying";
import { useT } from "@/i18n/client";
import { colors } from "@/theme";

/** The page below has moved: an open tour looks again where its mark is, as it does when the window changes. */
const pageMoved = () => window.dispatchEvent(new Event("resize"));

/** Below the header, which stays at the top, too (64 px). */
const STICKY_TOP = 72;

/**
 * The song that plays now, as long as the click runs: which section sounds and how far it is, or that nothing turns by
 * itself. The latter also as a notification. It stays in view while the page is scrolled.
 */
export default function NowPlaying() {
  const { hub: { page: t } } = useT();
  const song = useNowPlaying(({ play, title }) => {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    // one with the same tag takes the place of the other: the page may be open twice
    const notification = new Notification(title, { body: t.byHand.text, tag: play });
    notification.onclick = () => window.focus();
  });
  // the last one is still there while the band closes
  const [shown, setShown] = useState(song);
  if (song && song !== shown) setShown(song);

  return (
    <Box
      // tells the song, and not every section of it
      role="status"
      aria-atomic={false}
      sx={{ position: "sticky", top: STICKY_TOP, zIndex: 1 }}
    >
      <Collapse
        in={song !== null}
        timeout={{ enter: 450, exit: 200 }}
        easing={{ enter: EASE_OUT, exit: "ease-in" }}
        onEntered={pageMoved}
        onExited={pageMoved}
        sx={{ [REDUCED_MOTION]: { transition: "none !important" } }}
      >
        {shown && (
          <Box
            sx={{
              borderRadius: 1,
              px: { xs: 2, sm: 3 },
              py: 2,
              mb: 2,
              ...(shown.byHand
                ? { bgcolor: colors.byHand, color: "text.primary" }
                : { bgcolor: "primary.main", color: "primary.contrastText" }),
            }}
          >
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 2 }}>
              <Typography sx={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25, overflowWrap: "anywhere" }}>
                {shown.title}
              </Typography>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, flex: "none" }}>
                <Box aria-hidden sx={{ width: 12, height: 12, borderRadius: "50%", bgcolor: "currentColor", ...PULSE }} />
                <Typography sx={{ fontWeight: 600 }}>{t.playing}</Typography>
              </Box>
            </Box>
            {shown.byHand
              ? <Typography sx={{ mt: 0.5, fontSize: "1.125rem" }}>{t.byHand.text}</Typography>
              : <SectionProgress song={shown} />}
          </Box>
        )}
      </Collapse>
    </Box>
  );
}
