import type { FileStatus, SyncJobState } from "@/lib/syncTypes";

const numberFormat = new Intl.NumberFormat("de-DE");
const decimalFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
const dateTimeFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" });
const dateFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" });

export const formatNumber = (n: number): string => numberFormat.format(n);

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${numberFormat.format(bytes)} B`;
  if (bytes < 1024 * 1024) return `${decimalFormat.format(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${decimalFormat.format(bytes / (1024 * 1024))} MB`;
  return `${decimalFormat.format(bytes / (1024 * 1024 * 1024))} GB`;
}

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(iso: string | null | undefined): string {
  const date = parse(iso);
  return date ? dateTimeFormat.format(date) : "–";
}

export function formatDate(iso: string | null | undefined): string {
  const date = parse(iso);
  return date ? dateFormat.format(date) : "–";
}

export function formatDuration(job: SyncJobState): string {
  const start = parse(job.startedAt);
  const end = parse(job.finishedAt);
  if (!start || !end) return "";
  const seconds = Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000));
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

export type ChipColor = "success" | "info" | "warning" | "error" | "secondary" | "default";

export const STATUS_META: Record<FileStatus, { label: string; color: ChipColor; description: string }> = {
  "in-sync": { label: "Synchron", color: "success", description: "Lokal und in ChurchTools gleich" },
  "remote-newer": { label: "ChurchTools neuer", color: "info", description: "In ChurchTools gibt es eine neuere Version" },
  "local-changed": { label: "Lokal geändert", color: "warning", description: "Die Datei im Speicher wurde geändert oder hochgeladen" },
  conflict: { label: "Konflikt", color: "error", description: "Lokal und in ChurchTools geändert" },
  "local-only": { label: "Nur lokal", color: "secondary", description: "Nicht (mehr) in ChurchTools vorhanden" },
  "remote-only": { label: "Nur in ChurchTools", color: "default", description: "Noch nicht heruntergeladen" },
};

export const PHASE_LABEL: Record<SyncJobState["phase"], string> = {
  listing: "Liederliste wird aus ChurchTools geladen",
  comparing: "Dateien werden verglichen",
  downloading: "Dateien werden heruntergeladen",
  retrying: "Fehlgeschlagene Downloads werden wiederholt",
  saving: "Ergebnis wird gespeichert",
};
