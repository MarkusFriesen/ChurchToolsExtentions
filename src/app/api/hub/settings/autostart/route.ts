import type { LauncherAnswers } from '@/lib/hubSettings';
import { HttpError, json } from '@/lib/server/http';
import { askLauncher, withSongsHub } from '@/lib/server/hub/launcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Whether Songs Hub starts when the person signs in to the computer (`{ on }`). */
export async function PUT(request: Request): Promise<Response> {
  return withSongsHub(request, async ({ on }) => {
    if (typeof on !== 'boolean') throw new HttpError(400, 'on must be a boolean');
    return json<LauncherAnswers['autostart']>(await askLauncher({ ask: 'autostart', on }));
  });
}
