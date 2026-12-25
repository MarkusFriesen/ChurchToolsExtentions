// The server's event stream of one event (Live sync), see src/app/api/live/sync/[id]/route.ts.

import type { LiveSyncMove, LiveSyncPresence, LiveSyncSignal, LiveSyncViewChange } from "@/lib/liveTypes";

/** What the server sends, by the name of the message. */
interface ServerMessages {
  /** Only shows that the stream is alive. */
  ping: unknown;
  /** Where the group is, right after connecting. */
  state: LiveSyncMove;
  move: LiveSyncMove;
  view: LiveSyncViewChange;
  presence: LiveSyncPresence & { error?: string };
  signal: LiveSyncSignal;
  /** Where the click track is (ClickTrack), to be read with readCue. */
  cue: unknown;
}

type Handlers = { [K in keyof ServerMessages]: (data: ServerMessages[K]) => void };

/** Opens the stream. `heard` is called for every message, before its handler; returns false for a stream given up. */
export function openServerStream(url: string, handlers: Handlers, heard: (source: EventSource) => boolean) {
  const source = new EventSource(url);
  for (const [name, handle] of Object.entries(handlers) as [string, (data: unknown) => void][]) {
    source.addEventListener(name, (e) => {
      if (!heard(source)) return;
      let data: unknown;
      try { data = JSON.parse((e as MessageEvent<string>).data); } catch { return; }
      handle(data);
    });
  }
  return source;
}
