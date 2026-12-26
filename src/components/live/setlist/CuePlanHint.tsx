"use client";

import Box from "@mui/material/Box";
import Fade from "@mui/material/Fade";
import { colors } from "@/theme";
import { useT } from "@/i18n/client";

/**
 * Says at the top edge of the sheet, also in full screen, that the connection is down while the click runs. It takes no
 * room, so the sheet does not move, and no taps.
 */
export default function CuePlanHint({ shown }: { shown: boolean }) {
  const { live: { cue: t } } = useT();

  // the live region is always there, so that screen readers announce what appears in it
  return (
    <Box
      aria-live="polite"
      sx={{ position: "relative", height: 0, zIndex: 1, display: "flex", justifyContent: "center", pointerEvents: "none" }}
    >
      <Fade in={shown} unmountOnExit>
        <Box
          sx={{
            height: "fit-content",
            px: 1.25,
            py: 0.25,
            borderRadius: "0 0 8px 8px",
            bgcolor: colors.accentLow,
            color: colors.primary,
            fontSize: 12,
            lineHeight: "18px",
            whiteSpace: "nowrap",
            opacity: 0.95,
          }}
        >
          {t.onItsOwn}
        </Box>
      </Fade>
    </Box>
  );
}
