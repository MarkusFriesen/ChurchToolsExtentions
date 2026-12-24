// Songs and files as the ChurchTools API returns them, and the contents of the generated files.

import { PUBLIC_URL } from './config.mjs';
import { dbFiles, dbSongById } from './database.mjs';
import { buildPdf } from './pdf.mjs';
import { hash } from './songs.mjs';

const fileMeta = (f) => ({
  createdDate: f.createdDate,
  createdPerson: { id: 1 },
  modifiedDate: f.modifiedDate,
  modifiedPerson: { id: 1 },
});
const dbFileUrl = (f) => `${PUBLIC_URL}/?q=public/filedownload&id=${f.id}&filename=${hash(`${f.id}-${f.version}`)}`;

/** File as embedded in a song (schema FileOrLink: no id, no size). */
export const fileOrLink = (f) => ({
  domainType: 'song_arrangement',
  domainId: f.arrangementId,
  name: f.name,
  filename: hash(`${f.id}-${f.version}`),
  fileUrl: dbFileUrl(f),
  meta: fileMeta(f),
});

export function contentOf(f) {
  if (f.content) return { body: f.content, type: 'application/octet-stream' };
  const song = dbSongById.get(f.songId);
  if (f.name.toLowerCase().endsWith('.pdf')) {
    const pdf = buildPdf([
      [
        { font: 'F2', size: 28, x: 72, y: 740, text: song.name },
        { font: 'F1', size: 14, x: 72, y: 700, text: `Kategorie: ${song.category.name} - Version ${f.version}` },
      ],
    ]);
    return { body: pdf, type: 'application/pdf' };
  }
  const text = [
    '#LangCount=1',
    `#Title=${song.name}`,
    '#Editor=Mock ChurchTools',
    `#Version=${f.version}`,
    '---',
    song.name,
    'Strophe 1, Zeile 1',
    'Strophe 1, Zeile 2',
    '---',
    'Refrain, Zeile 1',
    `Refrain, Zeile 2 (Version ${f.version})`,
    '',
  ].join('\r\n');
  return { body: Buffer.from(text, 'utf8'), type: 'text/plain; charset=utf-8' };
}

/** CtFile as returned by /files/{domainType}/{id} and the upload. */
export const ctFile = (f) => ({
  id: f.id,
  domainType: 'song_arrangement',
  domainIdentifier: String(f.arrangementId),
  name: f.name,
  filename: hash(`${f.id}-${f.version}`),
  securityLevelId: 1,
  size: contentOf(f).body.length,
  imageUrl: null,
  fileUrl: dbFileUrl(f),
  meta: fileMeta(f),
});

export function songJson(song) {
  return {
    id: song.id,
    name: song.name,
    category: { ...song.category, sortKey: song.category.id, campusId: null },
    shouldPractice: false,
    author: 'Mock Autor',
    ccli: String(100000 + song.id),
    copyright: null,
    note: null,
    arrangements: song.arrangements.map((a) => ({
      id: a.id,
      name: a.name,
      isDefault: a.isDefault,
      keyOfArrangement: a.keyOfArrangement,
      bpm: a.bpm ?? null,
      beat: a.beat ?? null,
      duration: null,
      note: null,
      links: [],
      files: a.fileIds.map((fid) => fileOrLink(dbFiles.get(fid))),
      meta: { createdDate: '2023-01-01T09:00:00Z', modifiedDate: '2024-01-01T09:00:00Z' },
    })),
    meta: { createdDate: '2023-01-01T09:00:00Z', modifiedDate: '2024-01-01T09:00:00Z' },
  };
}
