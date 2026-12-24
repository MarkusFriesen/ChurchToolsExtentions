// The songs of the agendas, with their arrangements and files.

import crypto from 'node:crypto';
import { PUBLIC_URL } from './config.mjs';

// Each song: arrangements (>= 2), planned arrangement local index is never 1.
export const POOL = [
  { id: 1, name: 'Amazing Grace', cat: 'Klassiker', planned: 2, upperPdfExt: true, pages: 1 },
  { id: 2, name: '10000 Reasons', cat: 'Lobpreis', planned: 2, pages: 2 },
  { id: 3, name: 'Großer Gott, wir loben dich', cat: 'Choräle', planned: 3, pages: 1 },
  { id: 4, name: 'How Great Is Our God', cat: 'Lobpreis', planned: 2, pages: 1 },
  { id: 5, name: 'Oceans (Where Feet May Fail)', cat: 'Anbetung', planned: 2, pages: 2 },
  { id: 6, name: 'Gott ist gut', cat: 'Lobpreis', planned: 3, pages: 1 },
  { id: 7, name: 'Ich lobe meinen Gott', cat: 'Klassiker', planned: 2, pages: 1 },
  { id: 8, name: 'Heilig, heilig, heilig', cat: 'Anbetung', planned: 2, pages: 1 },
  { id: 9, name: 'Reckless Love', cat: 'Anbetung', planned: 2, pages: 2 },
];
export const NO_PDF_SONG = { id: 98, name: 'Nur Beamer', cat: 'Sonstiges', planned: 2, noPdfPlanned: true, pages: 1 };
export const BROKEN_SONG = { id: 99, name: 'Broken Song', cat: 'Sonstiges', planned: 2, broken: true, pages: 1 };
export const ALL_SONGS = [...POOL, NO_PDF_SONG, BROKEN_SONG];
export const SONG_BY_ID = new Map(ALL_SONGS.map((s) => [s.id, s]));

export const ARR_NAMES = ['Original', 'Lead Sheet', 'Akustik'];
export const arrId = (song, local) => song.id * 10 + local; // local = 1..3
// idx 0 = .sng, 1 = .pdf, 2 = chords .pdf, 3 = ChordPro
export const fileId = (song, local, idx) => song.id * 100 + local * 10 + idx;
// songs with an even id get a second PDF (chords) in their planned arrangement
export const hasChordsPdf = (song, local) =>
  song.id % 2 === 0 && local === song.planned && !song.broken && !song.noPdfPlanned;
// ChordPro files (Live section): every song but "Reckless Love" and the special songs has one in its first
// arrangement ("Original", key G); songs 1-4 also in their planned arrangement. Songs 5-8 thereby test the
// fallback to another arrangement (and the transposition to the planned key).
export const hasChordPro = (song, local) => song.id <= 8 && (local === 1 || (local === song.planned && song.id <= 4));
export const hash = (id) => crypto.createHash('md5').update(`mock-file-${id}`).digest('hex');
const fileUrl = (id) => `${PUBLIC_URL}/?q=public/filedownload&id=${id}&filename=${hash(id)}`;

function makeFile(song, local, idx) {
  const id = fileId(song, local, idx);
  const isPdf = idx === 1 || idx === 2;
  const isChordPro = idx === 3;
  const suffix = (local === 1 ? '' : local === 2 ? ' LEAD' : ' AKUSTIK') + (idx === 2 ? ' Akkorde' : '');
  let ext = isPdf ? 'pdf' : isChordPro ? (local === 1 ? 'cho' : 'chordpro') : 'sng';
  // exactly one file with an upper-case extension: Amazing Grace, planned arrangement (local 2)
  if (isPdf && song.upperPdfExt && local === song.planned) ext = 'PDF';
  const base = song.upperPdfExt && ext === 'PDF' ? song.name.toLowerCase() : song.name;
  return {
    name: `${base}${suffix}.${ext}`,
    filename: hash(id),
    fileUrl: fileUrl(id),
    meta: {
      id,
      bytes: isPdf ? 1500 + (id % 100) : 400,
      mimeType: isPdf ? 'application/pdf' : 'text/plain',
      createdAt: '2024-05-01T10:00:00Z',
    },
  };
}

export function makeSong(song) {
  const count = song.planned === 3 ? 3 : 2;
  const arrangements = [];
  for (let local = 1; local <= count; local++) {
    const isPlanned = local === song.planned;
    const files = [makeFile(song, local, 0)];
    if (!(isPlanned && song.noPdfPlanned)) files.push(makeFile(song, local, 1));
    if (hasChordsPdf(song, local)) files.push(makeFile(song, local, 2));
    if (hasChordPro(song, local)) files.push(makeFile(song, local, 3));
    arrangements.push({
      id: arrId(song, local),
      name: ARR_NAMES[local - 1],
      isDefault: local === 1,
      key: ['G', 'D', 'A'][local - 1],
      bpm: '72',
      beat: '4/4',
      files,
    });
  }
  return { id: song.id, name: song.name, category: { id: song.cat.length, name: song.cat }, arrangements };
}
