import type { SessionUser } from '@/lib/types';
import { HttpError, handleRoute, readJsonObject, renderText } from '@/lib/server/http';
import {
  joinRoom,
  parseClientId,
  parsePosition,
  parseSeq,
  parseSignal,
  parseView,
  passSignal,
  publishMove,
  publishView,
  SyncError,
  type SyncEventName,
} from '@/lib/server/liveSync';
import { withChurchTools } from '@/lib/server/auth';
import { isHubMode } from '@/lib/server/config';
import { getHubUser, withHubUser } from '@/lib/server/hub/access';
import { readSnapshot } from '@/lib/server/hub/snapshots';
import { requireEventAccess } from '@/lib/server/serviceData';
import { getSession } from '@/lib/server/session';
import { getMessages } from '@/i18n/server';
import { parseEventId } from '@/lib/server/validation';
import { errorMessage } from '@/lib/errorMessage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Keeps proxies from closing a quiet stream, and shows the device that it is alive: one that hears nothing for
 * 6 s (SILENT_MS in src/lib/client/liveSync/retry.ts) connects again. It carries the time on the server's steady
 * clock, by which a device can tell how late a cue arrived.
 */
const PING_MS = 2_000;
/** Safari holds back the first bytes of a stream until about 1 KB arrived: a comment of 2 KB opens it at once. */
const OPENING_PADDING = `:${' '.repeat(2048)}\n\n`;
/** A device that has not taken this much of what was sent to it is gone or stuck: its stream is given up. */
const MAX_WAITING_BYTES = 1024 * 1024;

async function requireUser(): Promise<SessionUser> {
  if (isHubMode()) {
    const device = await getHubUser();
    if (!device) throw new HttpError(401, 'unauthenticated');
    return device;
  }
  const session = await getSession();
  if (!session.jar || !session.user) throw new HttpError(401, 'unauthenticated');
  return session.user;
}

function asHttp(err: unknown): never {
  if (err instanceof SyncError) throw new HttpError(err.status, err.text);
  throw err;
}

/**
 * Live sync stream of an event (Server-Sent Events): `hello` (names the server's process, by whose clock all times are;
 * the first message), `state` (the group's place, right after connecting), `move`
 * (another device turned the page), `view` (what another device sees changed) and `presence` (the devices following
 * along and what they see), `signal` (another device wants to connect directly), `cue` (where the click track is, from
 * ClickTrack, see ../../cue; also right after connecting) and `ping`. `?client=` is the device's
 * id, `&seq=` the highest number of a page turn it knows, `&direct=1` that it can connect to others directly.
 * Only for users who can open the event. POST needs no check of its own: it only works for a device in the room.
 */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  if (isHubMode()) {
    return withHubUser((user) => openStream(request, id, user, async (eventId) => {
      if (!(await readSnapshot(eventId))) throw new HttpError(404, (m) => m.eventNotPrepared);
    }));
  }
  return withChurchTools((churchTools) =>
    openStream(request, id, churchTools.user, (eventId) => requireEventAccess(churchTools, eventId)));
}

/** `requireAccess` throws unless the user may open the event. */
async function openStream(
  request: Request, id: string, user: SessionUser, requireAccess: (eventId: number) => Promise<void>,
): Promise<Response> {
  const eventId = parseEventId(id);
  const texts = (await getMessages()).server; // start() below runs outside of the request scope
  const params = new URL(request.url).searchParams;
  let clientId: string;
  let seq: number;
  try {
    clientId = parseClientId(params.get('client'));
    seq = parseSeq(params.get('seq')) ?? 0;
  } catch (err) {
    asHttp(err);
  }

  await requireAccess(eventId);

  const encoder = new TextEncoder();
  let leave: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const end = (finish: () => void) => {
        if (closed) return;
        closed = true;
        if (heartbeat) clearInterval(heartbeat);
        leave?.();
        try { finish(); } catch { /* already closed */ }
      };
      const close = () => end(() => controller.close());
      const write = (text: string) => {
        if (closed) return;
        controller.enqueue(encoder.encode(text));
        // an error, unlike close(), also drops what is waiting
        if ((controller.desiredSize ?? 0) < -MAX_WAITING_BYTES) end(() => controller.error(new Error('too slow')));
      };
      const send = (event: SyncEventName, data: unknown) => write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

      write(OPENING_PADDING);
      write('retry: 3000\n\n');
      try {
        leave = joinRoom(eventId, { id: clientId, userId: user.id, name: user.firstName || texts.someone, direct: params.get('direct') === '1', seq, send });
      } catch (err) {
        const error = err instanceof SyncError ? renderText(err.text, texts) : errorMessage(err);
        send('presence', { clients: [], error });
        close();
        return;
      }
      heartbeat = setInterval(() => send('ping', Math.round(performance.now())), PING_MS);
      request.signal.addEventListener('abort', close);
    },
    cancel() {
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      leave?.();
    },
  }, new ByteLengthQueuingStrategy({ highWaterMark: 0 })); // desiredSize in bytes

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      // no-transform: no compression, which would hold the events back
      'Cache-Control': 'no-cache, no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}

/**
 * A device turned the page: `{ client, position, songId, index, block, line?, end?, view?, seq? }`; the other devices
 * follow. Or only what it sees changed: `{ client, view }`. Or something for one other device: `{ client, to, signal
 * }`.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return handleRoute(async () => {
    const user = await requireUser();
    const eventId = parseEventId(id);
    const body = await readJsonObject(request);
    try {
      const clientId = parseClientId(body.client);
      const view = body.view === undefined ? undefined : parseView(body.view);
      if (body.signal !== undefined)
        passSignal(eventId, clientId, user.id, parseClientId(body.to), parseSignal(body.signal));
      else if (view && body.position === undefined) publishView(eventId, clientId, user.id, view);
      else publishMove(eventId, clientId, user.id, parsePosition(body), view, parseSeq(body.seq));
    } catch (err) {
      asHttp(err);
    }
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  });
}
