"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import PowerSettingsNewIcon from "@mui/icons-material/PowerSettingsNew";
import { useT } from "@/i18n/client";

/** What is left of the page after Songs Hub was turned off. */
export default function TurnedOff() {
  const { hub: { off: t } } = useT();
  return (
    <Box
      component="main"
      role="status"
      sx={{
        minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2,
        color: "text.secondary",
      }}
    >
      <PowerSettingsNewIcon sx={{ fontSize: 56 }} aria-hidden />
      <Typography variant="h5" component="h1">{t.done}</Typography>
    </Box>
  );
}
