"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import SyncIcon from "@mui/icons-material/Sync";
import type { SyncOverview } from "@/lib/syncTypes";
import { tourMark } from "@/lib/client/tourSteps";
import { useT } from "@/i18n/client";
import { useFormat } from "../format";
import LastRun from "./LastRun";
import StatusDot from "./StatusDot";
import { progressOf, summarize } from "./summary";

interface SyncStatusProps {
  overview: SyncOverview;
  busy: boolean;
  error: string | null;
  onSync: () => void;
  onCancel: () => void;
}

const BUTTON_SX = { alignSelf: { xs: "stretch", sm: "center" }, flex: "none" };

/** The answer to "is everything in sync?": one sentence, one action, details on request. */
export default function SyncStatus({ overview, busy, error, onSync, onCancel }: SyncStatusProps) {
  const t = useT();
  const format = useFormat();
  const [showDetails, setShowDetails] = useState(false);
  const { job } = overview;
  const running = job?.status === "running";
  const summary = summarize(overview, t.settings, format);
  const finished = job && !running ? job : null;
  const progress = running && job ? progressOf(job) : null;
  const texts = t.settings.status;
  const warningCount = finished?.warningCount ?? 0;
  const openLabel = warningCount > 0
    ? texts.detailsWithWarnings(texts.warnings(warningCount, format.formatNumber(warningCount)))
    : texts.details;

  return (
    <Paper {...tourMark("sync")} component="section" aria-labelledby="sync-status-headline" sx={{ p: { xs: 2, sm: 3 } }}>
      <Box
        sx={{
          display: "flex",
          alignItems: { sm: "center" },
          flexDirection: { xs: "column", sm: "row" },
          gap: { xs: 2, sm: 3 },
        }}
      >
        <Box sx={{ display: "flex", gap: 1.75, flex: 1, minWidth: 0 }}>
          <StatusDot tone={summary.tone} />
          <Box sx={{ minWidth: 0 }}>
            {/* only the headline is announced; the progress detail changes on every poll */}
            <Typography
              id="sync-status-headline"
              aria-live="polite"
              variant="h6"
              component="h3"
              sx={{
                fontSize: { xs: "1.15rem", sm: "1.3rem" },
                lineHeight: 1.35,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {summary.headline}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, fontVariantNumeric: "tabular-nums" }}>
              {summary.meta}
              {finished && (
                <>
                  {" "}
                  {/* the separator wraps together with the link */}
                  <Box component="span" sx={{ whiteSpace: "nowrap" }}>
                    {summary.meta && "· "}
                    <Link
                      component="button"
                      type="button"
                      variant="body2"
                      onClick={() => setShowDetails((v) => !v)}
                      aria-expanded={showDetails}
                      sx={{ verticalAlign: "baseline", fontWeight: 600 }}
                    >
                      {showDetails ? texts.hideDetails : openLabel}
                    </Link>
                  </Box>
                </>
              )}
            </Typography>
          </Box>
        </Box>
        {running ? (
          <Button variant="outlined" color="inherit" onClick={onCancel} disabled={busy} sx={BUTTON_SX}>
            {t.common.cancel}
          </Button>
        ) : (
          <Button
            variant="contained"
            size="large"
            startIcon={<SyncIcon />}
            onClick={onSync}
            disabled={busy}
            sx={BUTTON_SX}
          >
            {texts.syncNow}
          </Button>
        )}
      </Box>
      {running && (
        <LinearProgress
          // a fresh element per mode: switching the variant in place left the bar at full width until the next update
          key={progress === null ? "indeterminate" : "determinate"}
          variant={progress === null ? "indeterminate" : "determinate"}
          value={progress ?? undefined}
          aria-label={texts.progressLabel}
          sx={{ mt: 2.5, height: 6, borderRadius: 3 }}
        />
      )}
      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}
      {finished && (
        <Collapse in={showDetails} unmountOnExit>
          <LastRun job={finished} />
        </Collapse>
      )}
    </Paper>
  );
}
