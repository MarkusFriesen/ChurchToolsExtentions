// What the devices of an event tell each other: the order of page turns, and checks of what arrives directly from
// another device (WebRTC), i.e. without the server having checked it.

import type { LiveSyncMove, LiveSyncPosition, LiveSyncView } from "@/lib/liveTypes";

export interface Stamp { seq: number; from: string }

export const stampOf = (move: LiveSyncMove): Stamp => ({ seq: move.seq ?? 0, from: move.from });
export const isAfter = (a: Stamp, b: Stamp) => a.seq > b.seq || (a.seq === b.seq && a.from > b.from);

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
export const isCount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
export const isView = (v: unknown): v is LiveSyncView =>
  isRecord(v) && [v.position, v.songId, v.first, v.last].every(isCount);
export const isPosition = (v: unknown): v is LiveSyncPosition =>
  isRecord(v) && [v.position, v.songId, v.index, v.block].every(isCount);
