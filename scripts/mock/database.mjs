// Song database for the song synchronization (settings page of the app). Song files carry meta.modifiedDate (like
// ChurchTools); uploads and deletes live in memory only.

import { SONG_COUNT } from './config.mjs';
import { DAY, isoSeconds } from './dates.mjs';
import { ALL_SONGS, makeSong } from './songs.mjs';
import { CATEGORIES, SPECIAL_TITLES, generatedTitle } from './titles.mjs';

/**
 * fileId -> { id, name, songId, arrangementId, kind: 'original'|'generated'|'upload', createdDate, modifiedDate,
 * version, content? }
 */
export const dbFiles = new Map();
/**
 * Songs in id order: { id, name, category: { id, name },
 * arrangements: [{ id, name, isDefault, keyOfArrangement, fileIds: [] }] }
 */
export const dbSongs = [];
export const dbSongById = new Map();
export const dbArrById = new Map();
export const deletedFiles = new Set();
export const touchedFiles = [];

function addSong(song) {
  dbSongs.push(song);
  dbSongById.set(song.id, song);
  for (const arr of song.arrangements) dbArrById.set(arr.id, { song, arr });
}

// the songs of the agenda part keep their deterministic files (served by handleFileDownload)
for (const s of ALL_SONGS) {
  const raw = makeSong(s);
  addSong({
    id: raw.id,
    name: raw.name,
    category: raw.category,
    arrangements: raw.arrangements.map((a) => ({
      id: a.id,
      name: a.name,
      isDefault: a.isDefault,
      keyOfArrangement: a.key,
      bpm: a.bpm,
      beat: a.beat,
      fileIds: a.files.map((f) => {
        dbFiles.set(f.meta.id, {
          id: f.meta.id,
          name: f.name,
          songId: raw.id,
          arrangementId: a.id,
          kind: 'original',
          createdDate: '2024-05-01T10:00:00Z',
          modifiedDate: '2024-05-01T10:00:00Z',
          version: 1,
        });
        return f.meta.id;
      }),
    })),
  });
}

for (let i = 0; i < SONG_COUNT; i++) {
  const id = 1000 + i;
  // a few songs share the title (and therefore the file name) of an earlier song => duplicate file names
  let name = i % 250 === 7 && i > 10 ? generatedTitle(i - 5) : generatedTitle(i);
  if (SPECIAL_TITLES[i]) name = SPECIAL_TITLES[i]; // characters that are invalid in file names
  const created = Date.UTC(2023, 0, 1) + ((i * 7919) % 500) * DAY;
  const modified = created + ((i * 104729) % 300) * DAY + (i % 24) * 3600000;
  const arrangements = [];
  const arrCount = i % 5 === 0 ? 2 : 1;
  for (let local = 1; local <= arrCount; local++) {
    const arrId = id * 10 + local;
    const suffix = local === 1 ? '' : ' (Akustik)';
    const files = [];
    if (i % 37 !== 0 || local > 1) files.push({ idx: 0, name: `${name}${suffix}.sng` }); // some songs have no .sng
    if (i % 3 === 0) files.push({ idx: 1, name: `${name}${suffix}.pdf` });
    const fileIds = files.map((f) => {
      const fileId = id * 100 + local * 10 + f.idx;
      dbFiles.set(fileId, {
        id: fileId,
        name: f.name,
        songId: id,
        arrangementId: arrId,
        kind: 'generated',
        createdDate: isoSeconds(created),
        modifiedDate: isoSeconds(modified),
        version: 1,
      });
      return fileId;
    });
    arrangements.push({
      id: arrId,
      name: local === 1 ? 'Standard' : 'Akustik',
      isDefault: local === 1,
      keyOfArrangement: ['C', 'D', 'E', 'G', 'A'][i % 5],
      fileIds,
    });
  }
  const catIdx = i % CATEGORIES.length;
  addSong({ id, name, category: { id: 100 + catIdx, name: CATEGORIES[catIdx] }, arrangements });
}
