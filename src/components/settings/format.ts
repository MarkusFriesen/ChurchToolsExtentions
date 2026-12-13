import { useMemo } from "react";
import type { FileStatus, SyncJobState } from "@/lib/syncTypes";
import { useI18n } from "@/i18n/client";
import type { Messages } from "@/i18n/messages";
import { colors } from "@/theme";

export function parseDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

const dayStart = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function formatDuration(job: SyncJobState): string {
  const start = parseDate(job.startedAt);
  const end = parseDate(job.finishedAt);
  if (!start || !end) return "";
  const seconds = Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000));
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

/** Number and date formats of the page in one language (Intl region tag + relative-day texts). */
export function createFormat(intlTag: string, texts: Messages["settings"]["format"]) {
  const numberFormat = new Intl.NumberFormat(intlTag);
  const decimalFormat = new Intl.NumberFormat(intlTag, { maximumFractionDigits: 1 });
  const timeFormat = new Intl.DateTimeFormat(intlTag, { hour: "2-digit", minute: "2-digit" });
  const dateFormat = new Intl.DateTimeFormat(intlTag, { day: "2-digit", month: "2-digit", year: "numeric" });
  const fullFormat = new Intl.DateTimeFormat(intlTag, { dateStyle: "full", timeStyle: "short" });

  const formatNumber = (n: number): string => numberFormat.format(n);

  function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${numberFormat.format(bytes)} B`;
    if (bytes < 1024 * 1024) return `${decimalFormat.format(bytes / 1024)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${decimalFormat.format(bytes / (1024 * 1024))} MB`;
    return `${decimalFormat.format(bytes / (1024 * 1024 * 1024))} GB`;
  }

  /** "today, 17:12", "yesterday, 09:30", otherwise "28/06/2024". */
  function formatRelative(iso: string | null | undefined, now = new Date()): string {
    const date = parseDate(iso);
    if (!date) return "–";
    const days = Math.round((dayStart(now) - dayStart(date)) / 86_400_000);
    if (days === 0) return texts.today(timeFormat.format(date));
    if (days === 1) return texts.yesterday(timeFormat.format(date));
    return dateFormat.format(date);
  }

  /** "Saturday 28 June 2024 at 10:00" (tooltips). */
  function formatFull(iso: string | null | undefined): string {
    const date = parseDate(iso);
    return date ? fullFormat.format(date) : "";
  }

  return { formatNumber, formatBytes, formatRelative, formatFull };
}

export type Format = ReturnType<typeof createFormat>;

/** The formats in the current UI language. */
export function useFormat(): Format {
  const { intlTag, t } = useI18n();
  return useMemo(() => createFormat(intlTag, t.settings.format), [intlTag, t]);
}

/** Group order of the file list: what needs attention first, the in-sync majority last. */
export const GROUP_ORDER: readonly FileStatus[] = ["conflict", "local-changed", "remote-newer", "remote-only", "local-only", "in-sync"];

/** Dot colour per status; the names and explanations are in `t.settings.fileStatus`. */
export const STATUS_DOT: Record<FileStatus, string> = {
  conflict: colors.statusConflict,
  "local-changed": colors.statusLocalChanged,
  "remote-newer": colors.statusRemoteNewer,
  "remote-only": colors.statusRemoteOnly,
  "local-only": colors.statusLocalOnly,
  "in-sync": colors.statusInSync,
};
