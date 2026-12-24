"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { SyncJobState } from "@/lib/syncTypes";
import { useT } from "@/i18n/client";
import { formatDuration, useFormat } from "../format";

/** Details of the last synchronization: when, by whom, what it did, and its warnings. */
export default function LastRun({ job }: { job: SyncJobState }) {
  const t = useT().settings;
  const { formatFull, formatNumber, formatRelative } = useFormat();
  const what = job.kind === "catalog" ? t.lastRun.catalogLoaded : t.lastRun.synced;
  const stopped = job.status === "cancelled" ? t.lastRun.cancelled : t.lastRun.failed;
  const result = job.status === "success" ? what : stopped;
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
        <Box
          component="time"
          dateTime={job.finishedAt ?? undefined}
          title={formatFull(job.finishedAt)}
          sx={{ fontWeight: 400 }}
        >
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
