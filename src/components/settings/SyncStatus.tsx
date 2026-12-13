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
import type { SyncJobState, SyncOverview } from "@/lib/syncTypes";
import { colors } from "@/theme";
import { useT } from "@/i18n/client";
import type { Messages } from "@/i18n/messages";
import { formatDuration, useFormat, type Format } from "./format";

// cyan means "newer in ChurchTools" in the list, so a running job pulses in the primary teal
const DOT = {
  ok: colors.statusInSync,
  attention: colors.statusLocalChanged,
  error: colors.error,
  idle: colors.outline,
  running: colors.primary,
} as const;

interface Summary {
  tone: keyof typeof DOT;
  headline: string;
  meta: string;
}

function summarize(overview: SyncOverview, t: Messages["settings"], f: Format): Summary {
  const { formatNumber, formatRelative } = f;
  const { job, counts, catalog, settings } = overview;
  const types = settings.extensions.join(", ");
  if (job?.status === "running") {
    const songs = t.status.songs(job.songs, formatNumber(job.songs));
    const detail =
      job.phase === "listing"
        ? job.pagesTotal
          ? t.status.listingProgress(formatNumber(job.pagesDone), formatNumber(job.pagesTotal), songs)
          : songs
        : job.phase === "downloading" || job.phase === "retrying"
          ? t.status.fileProgress(formatNumber(job.processed), formatNumber(job.toDownload))
          : "";
    return {
      tone: "running",
      headline: `${job.kind === "catalog" ? t.status.loadingList : t.phases[job.phase]} …`,
      meta: detail || t.status.startedAt(formatRelative(job.startedAt), job.startedBy),
    };
  }
  if (job?.status === "error") {
    return { tone: "error", headline: t.status.failed, meta: job.error ?? t.status.unknownError };
  }
  if (!catalog.fetchedAt) {
    return {
      tone: "idle",
      headline: t.status.never,
      meta: t.status.neverHint(types),
    };
  }
  const all = counts?.all ?? 0;
  const differing = all - (counts?.["in-sync"] ?? 0);
  const checked = t.status.checked(formatRelative(catalog.fetchedAt));
  if (differing === 0) {
    return { tone: "ok", headline: t.status.allInSync, meta: `${t.status.files(all, formatNumber(all))} · ${checked}` };
  }
  return {
    tone: "attention",
    headline: t.status.differing(differing, formatNumber(differing), formatNumber(all)),
    meta: checked,
  };
}

function progressOf(job: SyncJobState): number | null {
  if (job.phase === "listing") return job.pagesTotal ? (job.pagesDone / job.pagesTotal) * 100 : null;
  if (job.phase === "downloading" || job.phase === "retrying") return job.toDownload ? (job.processed / job.toDownload) * 100 : 100;
  return null;
}

function LastRun({ job }: { job: SyncJobState }) {
  const t = useT().settings;
  const { formatFull, formatNumber, formatRelative } = useFormat();
  const what = job.kind === "catalog" ? t.lastRun.catalogLoaded : t.lastRun.synced;
  const result = job.status === "success" ? what : job.status === "cancelled" ? t.lastRun.cancelled : t.lastRun.failed;
  const facts = [
    t.status.songs(job.songs, formatNumber(job.songs)),
    t.lastRun.filesInChurchTools(job.filesMatched, formatNumber(job.filesMatched)),
    ...(job.kind === "sync"
      ? [
          t.lastRun.added(formatNumber(job.added)),
          t.lastRun.updated(formatNumber(job.updated)),
          t.lastRun.unchanged(formatNumber(job.unchanged)),
          t.lastRun.skipped(formatNumber(job.skippedLocalChanges)),
          t.lastRun.failedCount(formatNumber(job.failed)),
        ]
      : []),
  ];
  return (
    <Box sx={{ pt: 2, mt: 2, borderTop: 1, borderColor: "divider", "& > *": { maxWidth: "75ch" } }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {t.lastRun.title(result)}{" "}
        <Box component="time" dateTime={job.finishedAt ?? undefined} title={formatFull(job.finishedAt)} sx={{ fontWeight: 400 }}>
          {formatRelative(job.finishedAt)}
        </Box>
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontVariantNumeric: "tabular-nums" }}>
        {t.lastRun.startedBy(job.startedBy)}
        {formatDuration(job) && t.lastRun.duration(formatDuration(job))}. {facts.join(" · ")}.
      </Typography>
      {job.warningCount > 0 && (
        <>
          <Typography variant="body2" sx={{ fontWeight: 600, mt: 2, mb: 0.5 }}>
            {t.status.warnings(job.warningCount, formatNumber(job.warningCount))}
          </Typography>
          <Box component="ul" sx={{ m: 0, pl: 2.5, maxHeight: 240, overflow: "auto" }}>
            {job.warnings.map((warning, i) => (
              <Typography component="li" variant="body2" color="text.secondary" key={i} sx={{ py: 0.25 }}>
                {warning}
              </Typography>
            ))}
          </Box>
          {job.warningCount > job.warnings.length && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {t.lastRun.moreWarnings(formatNumber(job.warningCount - job.warnings.length))}
            </Typography>
          )}
        </>
      )}
    </Box>
  );
}

interface SyncStatusProps {
  overview: SyncOverview;
  busy: boolean;
  error: string | null;
  onSync: () => void;
  onCancel: () => void;
}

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

  return (
    <Paper component="section" aria-labelledby="sync-status-headline" sx={{ p: { xs: 2, sm: 3 } }}>
      <Box sx={{ display: "flex", alignItems: { sm: "center" }, flexDirection: { xs: "column", sm: "row" }, gap: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: "flex", gap: 1.75, flex: 1, minWidth: 0 }}>
          <Box
            aria-hidden
            sx={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              bgcolor: DOT[summary.tone],
              flex: "none",
              mt: "9px",
              ...(running && {
                animation: "sync-pulse 1.4s ease-in-out infinite alternate",
                "@keyframes sync-pulse": { from: { opacity: 1 }, to: { opacity: 0.3 } },
                "@media (prefers-reduced-motion: reduce)": { animation: "none" },
              }),
            }}
          />
          <Box sx={{ minWidth: 0 }}>
            {/* only the headline is announced; the progress detail changes on every poll */}
            <Typography id="sync-status-headline" aria-live="polite" variant="h6" component="h3" sx={{ fontSize: { xs: "1.15rem", sm: "1.3rem" }, lineHeight: 1.35, fontVariantNumeric: "tabular-nums" }}>
              {summary.headline}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, fontVariantNumeric: "tabular-nums" }}>
              {summary.meta}
              {finished && (
                <>
                  {" "}
                  {/* the separator wraps together with the link */}
                  <Box component="span" sx={{ whiteSpace: "nowrap" }}>
                    {"· "}
                    <Link component="button" type="button" variant="body2" onClick={() => setShowDetails((v) => !v)} aria-expanded={showDetails} sx={{ verticalAlign: "baseline", fontWeight: 600 }}>
                      {showDetails
                        ? t.settings.status.hideDetails
                        : finished.warningCount > 0
                          ? t.settings.status.detailsWithWarnings(t.settings.status.warnings(finished.warningCount, format.formatNumber(finished.warningCount)))
                          : t.settings.status.details}
                    </Link>
                  </Box>
                </>
              )}
            </Typography>
          </Box>
        </Box>
        {running ? (
          <Button variant="outlined" color="inherit" onClick={onCancel} disabled={busy} sx={{ alignSelf: { xs: "stretch", sm: "center" }, flex: "none" }}>
            {t.common.cancel}
          </Button>
        ) : (
          <Button variant="contained" size="large" startIcon={<SyncIcon />} onClick={onSync} disabled={busy} sx={{ alignSelf: { xs: "stretch", sm: "center" }, flex: "none" }}>
            {t.settings.status.syncNow}
          </Button>
        )}
      </Box>
      {running && (
        <LinearProgress
          // a fresh element per mode: switching the variant in place left the bar at full width until the next update
          key={progress === null ? "indeterminate" : "determinate"}
          variant={progress === null ? "indeterminate" : "determinate"}
          value={progress ?? undefined}
          aria-label={t.settings.status.progressLabel}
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
