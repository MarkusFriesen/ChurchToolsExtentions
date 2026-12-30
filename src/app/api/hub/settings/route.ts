import type { HubSaved, HubSettings } from '@/lib/hubSettings';
import { json } from '@/lib/server/http';
import { askLauncher, withSongsHub } from '@/lib/server/hub/launcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The settings of Songs Hub and how its servers are. */
export async function GET(request: Request): Promise<Response> {
  return withSongsHub(request, async () => json<HubSettings>(await askLauncher({ ask: 'settings' })));
}

/** Saves the addresses (`{ churchTools, clickTrackOnline }`); the launcher checks them and restarts what needs them. */
export async function PUT(request: Request): Promise<Response> {
  return withSongsHub(request, async ({ churchTools, clickTrackOnline }) => {
    const addresses = { churchTools: String(churchTools ?? ''), clickTrackOnline: String(clickTrackOnline ?? '') };
    return json<HubSaved>(await askLauncher({ ask: 'save', addresses }));
  });
}
