// Downloads of the agenda songs' files and of the SongBeamer export.

import { makeAgenda, songsFor } from '../agenda.mjs';
import { chordProText } from '../chordPro.mjs';
import { EVENTS_BY_ID, hasAgenda } from '../events.mjs';
import { redirect, sendJson } from '../http.mjs';
import { scheduleCol } from '../schedule.mjs';
import { shortSngFile, sngFile, songPdf } from '../songFiles.mjs';
import { SONG_BY_ID, hasChordPro, hasChordsPdf } from '../songs.mjs';
import { isAuthed } from '../users.mjs';
import { buildZip } from '../zip.mjs';

export function handleAgendaExportDownload(req, res, url) {
  if (!isAuthed(req)) {
    return redirect(res, '/?q=login');
  }
  const event = EVENTS_BY_ID.get(Number(url.searchParams.get('id')));
  if (!event || !hasAgenda(event)) return sendJson(res, 404, { message: 'File not found' });
  const agenda = makeAgenda(event);
  const seen = new Set();
  const entries = [{ name: 'Schedule.col', data: Buffer.from(scheduleCol(agenda), 'utf8') }];
  for (const song of songsFor(event)) {
    if (seen.has(song.id)) continue;
    seen.add(song.id);
    entries.push({ name: `${song.name}.sng`, data: Buffer.from(sngFile(song), 'utf8') });
  }
  const zip = buildZip(entries);
  res.writeHead(200, {
    'Content-Type': 'application/zip',
    'Content-Length': zip.length,
    'Content-Disposition': 'attachment; filename="songbeamer.zip"',
  });
  res.end(zip);
}

const NOT_FOUND = { message: 'File not found' };

function sendText(res, text) {
  const body = Buffer.from(text, 'utf8');
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': body.length });
  res.end(body);
}

/** Whether a song has the file with this number (see fileId in ../songs.mjs). */
function hasFile(song, local, idx) {
  if (!song || local < 1 || local > 3 || (local === 3 && song.planned !== 3)) return false;
  if (idx === 1) return !(song.noPdfPlanned && local === song.planned);
  if (idx === 2) return hasChordsPdf(song, local);
  if (idx === 3) return hasChordPro(song, local);
  return idx === 0;
}

export function handleFileDownload(req, res, url) {
  if (!isAuthed(req)) {
    return redirect(res, '/?q=login');
  }
  const id = Number(url.searchParams.get('id'));
  const song = SONG_BY_ID.get(Math.floor(id / 100));
  const local = Math.floor(id / 10) % 10;
  const idx = id % 10;
  if (!hasFile(song, local, idx)) return sendJson(res, 404, NOT_FOUND);
  if (idx === 3) return sendText(res, chordProText(song, local));
  if (idx === 0) return sendText(res, shortSngFile(song, local));
  const body =
    song.broken && local === song.planned
      ? Buffer.from('<html><body>This is definitely not a PDF, just garbage bytes.</body></html>\n'.repeat(5), 'utf8')
      : songPdf(song, local);
  res.writeHead(200, {
    'Content-Type': 'application/pdf',
    'Content-Length': body.length,
    'Content-Disposition': 'inline; filename="file.pdf"',
  });
  res.end(body);
}
