"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import DownloadIcon from "@mui/icons-material/Download";
import { format } from "date-fns";
import { tourMark } from "@/lib/client/tourSteps";
import type { OfflineState } from "@/hooks/live/useOfflineCopies";
import { useI18n } from "@/i18n/client";

/** Below an event of the Live list: saves it on the server's computer for the offline hub; says since when it is. */
export default function PrepareOffline({ copy, working, error, prepare }: OfflineState) {
  const { t: { hub: { prepare: t }, live }, dateLocale } = useI18n();
  const problem = error ?? (copy?.failed ? t.failed(copy.failed) : null);
  let label = copy ? t.refresh : t.download;
  if (working) label = t.working;
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", columnGap: 1 }}>
      {copy && (
        <Typography variant="body2" color="text.secondary">
          {t.ready(format(new Date(copy.savedAt), live.dateFormats.savedAt, { locale: dateLocale }))}
        </Typography>
      )}
      {problem && <Typography variant="body2" color="error" role="alert">{problem}</Typography>}
      <Button
        {...tourMark("prepare")}
        size="small"
        onClick={prepare}
        disabled={working}
        startIcon={working ? <CircularProgress size={16} color="inherit" /> : <DownloadIcon />}
      >
        {label}
      </Button>
    </Box>
  );
}
