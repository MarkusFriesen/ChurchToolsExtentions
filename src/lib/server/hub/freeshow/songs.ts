// Which FreeShow show a prepared song is.

import type { LiveSong } from '@/lib/liveTypes';
import { parseChordPro, type SongSection } from '@/lib/chordpro/parse';
import { showNames, showSlides } from './client';
import { sharedSections } from './match';
import type { ShowName, Slide } from './show';
import { lettersOf, sameLetters } from './text';

export interface SongShow { showId: string; sheet: SongSection[]; slides: Slide[] }

/** Shows of the same name that are looked into. */
const MAX_NAMESAKES = 10;

/**
 * The show with the title of the song, in ChurchTools or in its ChordPro file, that also has words of its chord sheet:
 * rather no slide than another song. Null if there is none, or no chord sheet. Throws if FreeShow does not answer.
 */
export async function findShow(song: LiveSong): Promise<SongShow | null> {
  if (song.chordProStatus !== 'ok' || !song.chordPro) return null;
  const { meta, sections: sheet } = parseChordPro(song.chordPro.text);
  const titles = [song.title, meta.title].map(lettersOf);
  const named = (names: ShowName[]) => names.filter(({ name }) => {
    const letters = lettersOf(name);
    return titles.some((title) => sameLetters(title, letters));
  });
  let shows = named(await showNames());
  if (!shows.length) shows = named(await showNames(true));

  let best: SongShow | null = null;
  let most = 0;
  for (const { id } of shows.slice(0, MAX_NAMESAKES)) {
    const slides = await showSlides(id);
    const shared = sharedSections(sheet, slides);
    if (shared <= most) continue;
    most = shared;
    best = { showId: id, sheet, slides };
  }
  return best;
}
