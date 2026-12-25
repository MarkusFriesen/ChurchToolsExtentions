import type { OfflineCopies } from '@/lib/liveTypes';
import { withChurchTools } from '@/lib/server/auth';
import { isHubMode } from '@/lib/server/config';
import { json } from '@/lib/server/http';
import { withHubUser } from '@/lib/server/hub/access';
import { canWriteSnapshots, listSnapshots, toOfflineCopy } from '@/lib/server/hub/snapshots';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Which events are saved on this computer for the offline hub, and whether more can be. */
export async function GET(): Promise<Response> {
  if (isHubMode()) return withHubUser(async () => json<OfflineCopies>({ canPrepare: false, copies: [] }));
  return withChurchTools(async () => {
    const canPrepare = await canWriteSnapshots();
    return json<OfflineCopies>({ canPrepare, copies: canPrepare ? (await listSnapshots()).map(toOfflineCopy) : [] });
  });
}
