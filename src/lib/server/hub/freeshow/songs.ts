// Which FreeShow show a prepared song is.

import type { LiveSong } from '@/lib/liveTypes';
import { showNames, showSlides } from './client';
import { matchOf, sheetOf, type Match } from './matchCache';
import type { ShowName } from './show';
import { lettersOf, sameLetters, type Letters } from './text';

export interface SongShow { showId: string; match: Match }

/** Shows of the same name that are looked into. */
const MAX_NAMESAKES = 10;

/** The names' letters and the shows found by title, as long as the names are the same. */
const known = new WeakMap<ShowName[], { letters: Letters[]; named: Map<string, string[]> }>();

/** The shows with one of these titles. */
function showsNamed(names: ShowName[], titles: string[]): string[] {
  const cache = known.get(names) ?? { letters: names.map(({ name }) => lettersOf(name)), named: new Map() };
  known.set(names, cache);
  const key = titles.join('\n');
  let ids = cache.named.get(key);
  if (!ids) {
    const wanted = titles.map(lettersOf);
    ids = names.filter((_, i) => wanted.some((title) => sameLetters(title, cache.letters[i]))).map(({ id }) => id);
    cache.named.set(key, ids);
  }
  return ids.slice(0, MAX_NAMESAKES);
}

/**
 * The show with the title of the song, in ChurchTools or in its ChordPro file, that also has words of its chord sheet:
 * rather no slide than another song. Null if there is none, or no chord sheet. Throws if FreeShow does not answer and
 * has not told before. `freshMs`: slides older than that are read again, for the next time.
 */
export async function findShow(song: LiveSong, freshMs?: number): Promise<SongShow | null> {
  if (song.chordProStatus !== 'ok' || !song.chordPro) return null;
  const sheet = sheetOf(song.chordPro.text);
  const best = async (names: ShowName[]): Promise<SongShow | null> => {
    let found: SongShow | null = null;
    for (const showId of showsNamed(names, [song.title, sheet.title])) {
      const match = matchOf(sheet.sections, await showSlides(showId, freshMs));
      if (match.shared > (found?.match.shared ?? 0)) found = { showId, match };
    }
    return found;
  };
  const names = await showNames();
  const found = await best(names);
  if (found) return found;
  // it may just have been imported
  const again = await showNames(true);
  return again === names ? null : best(again);
}
