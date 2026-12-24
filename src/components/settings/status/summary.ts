// The state of the synchronization in one sentence.

import type { SyncJobState, SyncOverview } from "@/lib/syncTypes";
import type { Messages } from "@/i18n/messages";
import type { Format } from "../format";

export type Tone = "ok" | "attention" | "error" | "idle" | "running";

export interface Summary { tone: Tone; headline: string; meta: string }

type Texts = Messages["settings"];

function jobDetail(job: SyncJobState, t: Texts, formatNumber: Format["formatNumber"]): string {
  if (job.phase === "listing") {
    const songs = t.status.songs(job.songs, formatNumber(job.songs));
    if (!job.pagesTotal) return songs;
    return t.status.listingProgress(formatNumber(job.pagesDone), formatNumber(job.pagesTotal), songs);
  }
  if (job.phase === "downloading" || job.phase === "retrying") {
    return t.status.fileProgress(formatNumber(job.processed), formatNumber(job.toDownload));
  }
  return "";
}

export function summarize(overview: SyncOverview, t: Texts, { formatNumber, formatRelative }: Format): Summary {
  const { job, counts, catalog, settings } = overview;
  if (job?.status === "running") {
    return {
      tone: "running",
      headline: `${job.kind === "catalog" ? t.status.loadingList : t.phases[job.phase]} …`,
      meta: jobDetail(job, t, formatNumber) || t.status.startedAt(formatRelative(job.startedAt), job.startedBy),
    };
  }
  if (job?.status === "error") {
    return { tone: "error", headline: t.status.failed, meta: job.error ?? t.status.unknownError };
  }
  if (!catalog.fetchedAt) {
    return { tone: "idle", headline: t.status.never, meta: t.status.neverHint(settings.extensions.join(", ")) };
  }
  const all = counts?.all ?? 0;
  const differing = all - (counts?.["in-sync"] ?? 0);
  const checked = t.status.checked(formatRelative(catalog.fetchedAt));
  if (differing === 0) {
    const meta = `${t.status.files(all, formatNumber(all))} · ${checked}`;
    return { tone: "ok", headline: t.status.allInSync, meta };
  }
  return {
    tone: "attention",
    headline: t.status.differing(differing, formatNumber(differing), formatNumber(all)),
    meta: checked,
  };
}

/** How far a running job is, in percent; null: unknown. */
export function progressOf(job: SyncJobState): number | null {
  if (job.phase === "listing") return job.pagesTotal ? (job.pagesDone / job.pagesTotal) * 100 : null;
  if (job.phase !== "downloading" && job.phase !== "retrying") return null;
  return job.toDownload ? (job.processed / job.toDownload) * 100 : 100;
}
