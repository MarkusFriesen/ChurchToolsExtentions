import type { LiveSetlist } from '@/lib/liveTypes';
import { isHubMode } from '@/lib/server/config';
import { getStatus } from '@/lib/server/errors';
import { HttpError, json } from '@/lib/server/http';
import { withHubUser } from '@/lib/server/hub/access';
import { readSnapshot } from '@/lib/server/hub/snapshots';
import { loadLiveSongs } from '@/lib/server/live';
import { withSource } from '@/lib/server/source';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The event as prepared for the offline hub. */
function fromSnapshot(id: string): Promise<Response> {
  return withHubUser(async () => {
    const snapshot = await readSnapshot(parseEventId(id));
    if (!snapshot) throw new HttpError(404, (m) => m.eventNotPrepared);
    return json<LiveSetlist>(snapshot.setlist);
  });
}

/** The event with its agenda songs in order, each with its ChordPro text. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  if (isHubMode()) return fromSnapshot(id);
  return withSource(async (source) => {
    const eventId = parseEventId(id);
    // only decides whether the song view offers the editor: the songs are shown without it, too
    const permissions = await source.songPermissions().catch((err: unknown) => {
      if (getStatus(err) === 401) throw err;
      return null;
    });
    const service = (await source.getService(eventId)) ?? { name: '', startDate: '', endDate: '' };
    const { songs, at } = await loadLiveSongs(source, eventId, permissions);
    return json<LiveSetlist>({ event: { ...service, id: eventId }, songs, fetchedAt: new Date(at).toISOString() });
  });
}
