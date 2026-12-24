import type { ChordProFile, ChordProSaveResult } from '@/lib/chordProTypes';
import { getMessages } from '@/i18n/server';
import { withChurchTools } from '@/lib/server/auth';
import { json, readJsonObject } from '@/lib/server/http';
import { requireSongAccess } from '@/lib/server/songs/access';
import {
  loadChordProFile,
  MAX_CHORDPRO_BYTES,
  parseChordProRef,
  parseChordProSave,
  saveChordProFile,
} from '@/lib/server/songs/chordpro';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** JSON escapes make the text longer; the file itself is checked in `saveChordProFile`. */
const MAX_SAVE_BYTES = 4 * MAX_CHORDPRO_BYTES;

/** Opens a ChordPro file for editing: `?song=&arrangement=&name=`. */
export async function GET(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, jar, user }) => {
    const query = new URL(request.url).searchParams;
    const ref = parseChordProRef({ songId: query.get('song'), arrangementId: query.get('arrangement'), name: query.get('name') });
    return json<ChordProFile>(await loadChordProFile(client, jar, ref, await requireSongAccess(client, user)));
  });
}

/** Saves the edited file to ChurchTools, replacing the one there: `ChordProSaveRequest`. */
export async function PUT(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, jar, user }) => {
    const save = parseChordProSave(await readJsonObject(request, MAX_SAVE_BYTES));
    const { version, oldVersionLeft } = await saveChordProFile(
      client,
      jar,
      save,
      await requireSongAccess(client, user),
    );
    return json<ChordProSaveResult>({
      version,
      warning: oldVersionLeft ? (await getMessages()).server.oldVersionNotDeleted : null,
    });
  });
}
