// Agendas: which songs an event plans.

import { dbArrById, dbFiles } from './database.mjs';
import { BROKEN_SUNDAY, DAY, dmy, mod, startOfUtcDay, weekOffset } from './dates.mjs';
import { isYouthEvent } from './events.mjs';
import { fileOrLink } from './songJson.mjs';
import { ARR_NAMES, BROKEN_SONG, NO_PDF_SONG, POOL, arrId, makeSong } from './songs.mjs';

function sundayDate(event) {
  return startOfUtcDay(new Date(event.startDate));
}

/** Ordered list of planned songs (SONG objects, may contain duplicates) for a Sunday event. */
function plannedSongs(event) {
  const day = sundayDate(event);
  const w = Math.floor(day.getTime() / (7 * DAY));
  const count = mod(w, 2) === 0 ? 5 : 4;
  const list = [];
  for (let k = 0; k < count; k++) list.push(POOL[mod(w * 3 + k * 2, POOL.length)]);
  const off = weekOffset(day);
  if (mod(off, 2) === 0 && list.length >= 5) {
    list[4] = list[0]; // same song planned twice
  } else if (mod(off, 2) === 0) {
    list.push(list[0]);
  }
  if (mod(off, 3) === 0) list[1] = NO_PDF_SONG; // "no PDF" song at song position 2
  if (day.getTime() === BROKEN_SUNDAY.getTime()) list[2] = BROKEN_SONG;
  return list;
}

/** Songs of an event's agenda: the youth service sings three of the morning songs in reverse order. */
export function songsFor(event) {
  const songs = plannedSongs(event);
  return isYouthEvent(event)
    ? songs
        .filter((s) => !s.broken)
        .reverse()
        .slice(0, 3)
    : songs;
}

export function makeAgenda(event) {
  const day = sundayDate(event);
  const songs = songsFor(event);
  let pos = 1;
  const base = event.id * 100;
  const items = [{ id: base + pos, position: pos++, type: 'header', title: 'Lobpreis', note: null, song: null }];
  for (const s of songs) {
    items.push({
      id: base + pos,
      position: pos++,
      type: 'song',
      title: s.name,
      note: null,
      song: { songId: s.id, arrangementId: arrId(s, s.planned), title: s.name, arrangement: ARR_NAMES[s.planned - 1] },
    });
  }
  items.push({ id: base + pos, position: pos++, type: 'normal', title: 'Predigt', note: 'Pastor Müller', song: null });
  return {
    id: event.id,
    name: `${event.name} ${dmy(day)}`,
    series: 'Gottesdienste',
    total: items.length,
    items,
  };
}

export function agendaSongs(event) {
  const seen = new Set();
  const out = [];
  for (const s of songsFor(event)) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    const raw = makeSong(s);
    // the current files of the song database below: uploads and deletes show up in the agenda, too
    for (const a of raw.arrangements)
      a.files = dbArrById.get(a.id).arr.fileIds.map((fid) => fileOrLink(dbFiles.get(fid)));
    out.push(raw);
  }
  return out;
}
