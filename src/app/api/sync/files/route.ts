import type { NextRequest } from 'next/server';
import type { SongFilesPage } from '@/lib/syncTypes';
import { withChurchTools } from '@/lib/server/auth';
import { json } from '@/lib/server/http';
import { requireSongAccess } from '@/lib/server/songs/access';
import { parseFileQuery, querySongFiles } from '@/lib/server/songs/fileView';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** One page of the file view: `?q=&status=&offset=0&limit=100`. */
export async function GET(request: NextRequest): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    const query = parseFileQuery(request.nextUrl);
    const permissions = await requireSongAccess(client, user);
    return json<SongFilesPage>(await querySongFiles(query, permissions));
  });
}
