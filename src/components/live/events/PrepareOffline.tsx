"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import DownloadIcon from "@mui/icons-material/Download";
import { format } from "date-fns";
import { tourMark } from "@/lib/client/tourSteps";
import type { OfflineState } from "@/hooks/live/usePrepareOffline";
import { useI18n } from "@/i18n/client";

interface PrepareOfflineProps extends Omit<OfflineState, "prepare"> {
  /** Missing where it cannot be saved now: only the states are shown. */
  prepare?: OfflineState["prepare"];
  /** More about the copy, and what else it lacks, in a few words each. */
  states?: string[];
  problems?: string[];
}

/** Below an event of a list: saves it on the server's computer for the offline hub; says since when it is there. */
export default function PrepareOffline(props: PrepareOfflineProps) {
  const { copy, working, error, prepare, states = [], problems = [] } = props;
  const { t: { hub: { prepare: t }, live }, dateLocale } = useI18n();
  const ready = copy && t.ready(format(new Date(copy.savedAt), live.dateFormats.savedAt, { locale: dateLocale }));
  const facts = [ready, ...states].filter(Boolean).join(" · ");
  const wrong = [copy?.failed ? t.failed(copy.failed) : "", ...problems].filter(Boolean);
  let label = copy ? t.refresh : t.download;
  if (working) label = t.working;
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 2, px: 2, py: 0.5 }}>
      <Box sx={{ flex: "1 1 220px", minWidth: 0 }}>
        {facts && <Typography variant="body2" color="text.secondary">{facts}</Typography>}
        {wrong.map((text) => <Typography key={text} variant="body2" color="error">{text}</Typography>)}
        {error && <Typography variant="body2" color="error" role="alert">{error}</Typography>}
      </Box>
      {prepare && (
        <Button
          {...tourMark("prepare")}
          size="small"
          onClick={prepare}
          disabled={working}
          startIcon={working ? <CircularProgress size={16} color="inherit" /> : <DownloadIcon />}
          sx={{ ml: "auto" }}
        >
          {label}
        </Button>
      )}
    </Box>
  );
}
