// The drummer's phone plays the click: ClickTrack runs on the hub computer in its own hub mode (HUB_CLICKTRACK_URL)
// and the phone opens it over the Wi-Fi. Its cues come back through ClickTrack's server, with CLICKTRACK_CUE_SECRET.
// The hub page shows the phone how to join; for that ClickTrack tells this computer, and nobody else, its pairing code.

import { getHubClickTrackUrl } from '../config';

const TIMEOUT_MS = 1500;

export interface ClickTrackInfo {
  code: string;
  /** Ids of the services whose click tracks it has. */
  events: number[];
}

export type DrummerLink =
  | { state: 'off' }
  | { state: 'unreachable'; url: string }
  | ({ state: 'ok'; port: string } & ClickTrackInfo);

/** What ClickTrack answers to GET /api/hub/info; null if something else answers there. */
export function parseClickTrackInfo(body: unknown): ClickTrackInfo | null {
  const { ok, app, code, events } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  if (ok !== true || app !== 'clicktrack' || typeof code !== 'string' || !/^[A-Z0-9]{6,32}$/.test(code)) return null;
  const ids = Array.isArray(events) ? events.filter((id): id is number => Number.isSafeInteger(id) && id > 0) : [];
  return { code, events: ids };
}

/** `port`: where the phone reaches ClickTrack, under any address of this computer. */
export const drummerJoinUrl = (address: string, port: string, code: string): string =>
  `http://${address}:${port}/join?code=${encodeURIComponent(code)}`;

export async function drummerLink(): Promise<DrummerLink> {
  const url = getHubClickTrackUrl();
  if (!url) return { state: 'off' };
  try {
    const res = await fetch(`${url}/api/hub/info`, {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const info = res.ok ? parseClickTrackInfo(await res.json()) : null;
    return info ? { state: 'ok', port: new URL(url).port, ...info } : { state: 'unreachable', url };
  } catch {
    return { state: 'unreachable', url };
  }
}
