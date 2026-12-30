import type { OfflineCopies } from '@/lib/liveTypes';
import { withChurchTools } from '@/lib/server/auth';
import { getHubLinkUrl, isHubMode } from '@/lib/server/config';
import { json } from '@/lib/server/http';
import { withHubUser } from '@/lib/server/hub/access';
import { canWriteSnapshots, listSnapshots, listUpcoming, toOfflineCopy } from '@/lib/server/hub/snapshots';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Which events are saved on this computer for the offline hub, whether more can be, and where the hub is at church. */
export async function GET(): Promise<Response> {
  if (isHubMode()) {
    return withHubUser(async () => {
      const nothingPrepared = (await listUpcoming()).length ? undefined : true;
      return json<OfflineCopies>({ canPrepare: false, copies: [], nothingPrepared });
    });
  }
  return withChurchTools(async () => {
    const canPrepare = await canWriteSnapshots();
    const copies = canPrepare ? (await listSnapshots()).map(toOfflineCopy) : [];
    return json<OfflineCopies>({ canPrepare, copies, hubLink: getHubLinkUrl() ?? undefined });
  });
}
