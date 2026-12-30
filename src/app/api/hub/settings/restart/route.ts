import { json } from '@/lib/server/http';
import { askLauncher, withSongsHub } from '@/lib/server/hub/launcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Starts ClickTrack now, if it is down, instead of at the launcher's next attempt. */
export async function POST(request: Request): Promise<Response> {
  return withSongsHub(request, async () => json(await askLauncher({ ask: 'restart', server: 'clickTrack' })));
}
