import type { ChordProFile, ChordProSaveResult } from '@/lib/chordProTypes';
import { getMessages } from '@/i18n/server';
import { json, readJsonObject, renderText } from '@/lib/server/http';
import { MAX_CHORDPRO_BYTES, parseChordProRef, parseChordProSave } from '@/lib/server/songs/chordpro';
import { withSource } from '@/lib/server/source';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** JSON escapes make the text longer; the file itself is checked when it is saved. */
const MAX_SAVE_BYTES = 4 * MAX_CHORDPRO_BYTES;

/** Opens a ChordPro file for editing: `?song=&arrangement=&name=`. */
export async function GET(request: Request): Promise<Response> {
  return withSource(async (source) => {
    const query = new URL(request.url).searchParams;
    const ref = parseChordProRef({ songId: query.get('song'), arrangementId: query.get('arrangement'), name: query.get('name') });
    return json<ChordProFile>(await source.openChordSheet(ref));
  });
}

/** Saves the edited file, replacing the one there: `ChordProSaveRequest`. */
export async function PUT(request: Request): Promise<Response> {
  return withSource(async (source) => {
    const save = parseChordProSave(await readJsonObject(request, MAX_SAVE_BYTES));
    const { version, warning } = await source.saveChordSheet(save);
    return json<ChordProSaveResult>({
      version,
      warning: warning && renderText(warning, (await getMessages()).server),
    });
  });
}
