import type { FileStatus, SyncJobState } from "@/lib/syncTypes";
import { colors } from "@/theme";

const numberFormat = new Intl.NumberFormat("de-DE");
const decimalFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
const timeFormat = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });
const dateFormat = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
const fullFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "full", timeStyle: "short" });

export const formatNumber = (n: number): string => numberFormat.format(n);

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${numberFormat.format(bytes)} B`;
  if (bytes < 1024 * 1024) return `${decimalFormat.format(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${decimalFormat.format(bytes / (1024 * 1024))} MB`;
  return `${decimalFormat.format(bytes / (1024 * 1024 * 1024))} GB`;
}

export function parseDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

const dayStart = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "heute, 17:12", "gestern, 09:30", otherwise "28.06.2024". */
export function formatRelative(iso: string | null | undefined, now = new Date()): string {
  const date = parseDate(iso);
  if (!date) return "–";
  const days = Math.round((dayStart(now) - dayStart(date)) / 86_400_000);
  if (days === 0) return `heute, ${timeFormat.format(date)}`;
  if (days === 1) return `gestern, ${timeFormat.format(date)}`;
  return dateFormat.format(date);
}

/** "Samstag, 28. Juni 2024 um 10:00" (tooltips). */
export function formatFull(iso: string | null | undefined): string {
  const date = parseDate(iso);
  return date ? fullFormat.format(date) : "";
}

export function formatDuration(job: SyncJobState): string {
  const start = parseDate(job.startedAt);
  const end = parseDate(job.finishedAt);
  if (!start || !end) return "";
  const seconds = Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000));
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

/** Group order of the file list: what needs attention first, the in-sync majority last. */
export const GROUP_ORDER: readonly FileStatus[] = ["conflict", "local-changed", "remote-newer", "remote-only", "local-only", "in-sync"];

export const STATUS_META: Record<FileStatus, { label: string; dot: string; description: string }> = {
  conflict: { label: "Konflikt", dot: colors.statusConflict, description: "Lokal und in ChurchTools geändert" },
  "local-changed": { label: "Lokal geändert", dot: colors.statusLocalChanged, description: "Die Datei im Speicher weicht von der geladenen Version ab" },
  "remote-newer": { label: "In ChurchTools neuer", dot: colors.statusRemoteNewer, description: "In ChurchTools gibt es eine neuere Version" },
  "remote-only": { label: "Nur in ChurchTools", dot: colors.statusRemoteOnly, description: "Noch nicht in den Speicher geladen" },
  "local-only": { label: "Nur lokal", dot: colors.statusLocalOnly, description: "Nicht (mehr) in ChurchTools vorhanden" },
  "in-sync": { label: "Synchron", dot: colors.statusInSync, description: "Lokal und in ChurchTools gleich" },
};

export const PHASE_LABEL: Record<SyncJobState["phase"], string> = {
  listing: "Liederliste wird aus ChurchTools geladen",
  comparing: "Dateien werden verglichen",
  downloading: "Dateien werden heruntergeladen",
  retrying: "Fehlgeschlagene Downloads werden wiederholt",
  saving: "Ergebnis wird gespeichert",
};
