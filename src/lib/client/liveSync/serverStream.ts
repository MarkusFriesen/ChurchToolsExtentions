// The server's event stream of one event (Live sync), see src/app/api/live/sync/[id]/route.ts.

import type { LiveSyncMove, LiveSyncPresence, LiveSyncSignal, LiveSyncViewChange } from "@/lib/liveTypes";
import { readStreamedCue, type StreamedCue } from "@/lib/pageCue";

/** What the server sends, by the name of the message. */
interface ServerMessages {
  /** The first one: names the server's process. After a restart it is another one, with another clock. */
  hello: string;
  /** Shows that the stream is alive, and the time on the server's steady clock. */
  ping: number;
  /** Where the group is, right after connecting. */
  state: LiveSyncMove;
  move: LiveSyncMove;
  view: LiveSyncViewChange;
  presence: LiveSyncPresence & { error?: string };
  signal: LiveSyncSignal;
  /** Where the click track is (ClickTrack). One that cannot be read is dropped. */
  cue: StreamedCue;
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
      if (name === "cue") data = readStreamedCue(data);
      if (data !== null) handle(data);
    });
  }
  return source;
}
