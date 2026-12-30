import type { OfflineCopy, TracksResult } from "@/lib/liveTypes";

/** The click tracks of an event as ClickTrack on the hub computer has them. */
export interface LocalTracks {
  /** ClickTrack answers, and has none of the event. */
  missing: boolean;
  /** When they were written, by the clock of this computer; not from an older ClickTrack. */
  savedAt?: string;
}

/**
 * What is wrong with the click tracks of a prepared event. What came of the last download is known only in the tab that
 * made it, so what ClickTrack has by now counts more: click tracks handed over since then, and ones that are older than
 * the chord sheets.
 */
export function tracksProblem(
  copy: OfflineCopy, { missing, savedAt }: LocalTracks,
): Exclude<TracksResult, "saved"> | "missing" | "old" | null {
  if (copy.tracks === "saved") return missing ? "missing" : null;
  const newer = savedAt === undefined ? null : Date.parse(savedAt) >= Date.parse(copy.savedAt);
  if (newer) return null;
  if (copy.tracks) return copy.tracks;
  if (missing) return "missing";
  return newer === false ? "old" : null;
}
