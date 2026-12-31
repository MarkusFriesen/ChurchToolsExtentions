import type { NowPlaying } from '@/lib/liveTypes';
import { isHubMode } from '@/lib/server/config';
import { handleRoute, HttpError } from '@/lib/server/http';
import { nowPlaying } from '@/lib/server/hub/nowPlaying';
import { isLoopback } from '@/lib/server/hub/peer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** A line now and then, so that a browser that is gone is noticed. */
const PING_MS = 15_000;

/**
 * For the hub page (Server-Sent Events): the song that plays now (NowPlaying), or null; right after connecting and with
 * every change. A stream: the page shows the click as it runs, and in the background it may ask only now and then.
 */
export async function GET(request: Request): Promise<Response> {
  return handleRoute(async () => {
    // like the hub page: no other device can use it
    if (!isHubMode() || !isLoopback(request.headers)) throw new HttpError(404, 'Not found');
    const encoder = new TextEncoder();
    let leave = () => {};
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const write = (text: string) => controller.enqueue(encoder.encode(text));
        const send = (song: NowPlaying | null) => write(`data: ${JSON.stringify(song)}\n\n`);
        const stopListening = nowPlaying.listen(send);
        const ping = setInterval(() => write(': ping\n\n'), PING_MS);
        leave = () => {
          leave = () => {};
          stopListening();
          clearInterval(ping);
        };
        request.signal.addEventListener('abort', () => {
          leave();
          try { controller.close(); } catch { /* already closed */ }
        });
        write('retry: 3000\n\n');
        send(nowPlaying.song);
      },
      cancel() { leave(); },
    });
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, no-transform',
      },
    });
  });
}
