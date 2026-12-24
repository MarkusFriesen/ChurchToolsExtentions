"use client";

import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import TextDecreaseIcon from "@mui/icons-material/TextDecrease";
import TextIncreaseIcon from "@mui/icons-material/TextIncrease";
import type { TextSize } from "@/hooks/live/useTextSize";
import { useT } from "@/i18n/client";
import MenuSection from "./MenuSection";

/** Smaller or larger chord sheets. */
export default function TextSizeSection({ textSize, changeTextSize, canShrink, canGrow }: TextSize) {
  const { live: { settings: t } } = useT();

  return (
    <MenuSection title={t.textSize}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <IconButton onClick={() => changeTextSize(-1)} disabled={!canShrink} aria-label={t.smaller}>
          <TextDecreaseIcon />
        </IconButton>
        <Typography sx={{ minWidth: 48, textAlign: "center", fontWeight: 600 }} aria-live="polite">
          {textSize} px
        </Typography>
        <IconButton onClick={() => changeTextSize(1)} disabled={!canGrow} aria-label={t.larger}>
          <TextIncreaseIcon />
        </IconButton>
      </Box>
    </MenuSection>
  );
}
