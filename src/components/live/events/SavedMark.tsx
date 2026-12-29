"use client";

import Box from "@mui/material/Box";
import CloudDoneOutlinedIcon from "@mui/icons-material/CloudDoneOutlined";
import { colors } from "@/theme";
import { useT } from "@/i18n/client";

/** On an event that is saved on the device: it opens without a connection too. */
export default function SavedMark() {
  const { events: t } = useT();
  return (
    <Box
      component="span"
      title={t.saved}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 0.5,
        color: colors.onSurfaceVariant,
        fontSize: "0.8rem",
        flexShrink: 0,
      }}
    >
      <CloudDoneOutlinedIcon fontSize="small" />
      <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>{t.saved}</Box>
    </Box>
  );
}
