// Pages and files outside the API, and what the mock tells about itself.

import { PUBLIC_URL } from '../config.mjs';
import { BROKEN_SUNDAY, NEXT_SUNDAY, RANGE_END, RANGE_START, ymd } from '../dates.mjs';
import { ALL_EVENTS, EVENTS_BY_ID } from '../events.mjs';
import { redirect, sendJson } from '../http.mjs';
import { handleAgendaExportDownload, handleFileDownload } from './downloads.mjs';
import { BROKEN_SONG, NO_PDF_SONG } from '../songs.mjs';

const LOGO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150" viewBox="0 0 150 150">' +
  '<rect width="150" height="150" rx="24" fill="#0f9d9a"/>' +
  '<text x="75" y="75" font-family="Arial, Helvetica, sans-serif" font-size="64" font-weight="700" fill="#ffffff" ' +
  'text-anchor="middle" dominant-baseline="central">MG</text>' +
  '</svg>';

export function publicRoutes({ req, res, url, path, method }) {
  if (path === '/' && method === 'GET') {
    const q = url.searchParams.get('q');
    if (q === 'login') {
      const html = '<!doctype html><html><body><h1>Mock ChurchTools login</h1></body></html>';
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }
    if (q === 'public/filedownload') return handleFileDownload(req, res, url);
    if (q === 'public/agendaexport') return handleAgendaExportDownload(req, res, url);
  }
  if (path === '/api/info' && method === 'GET') {
    return sendJson(res, 200, {
      build: '99999',
      version: '3.137.0-mock',
      siteName: 'Mock-Gemeinde Musterstadt',
      shortName: 'Mock-Gemeinde',
    });
  }
  if (path === '/logo' && method === 'GET') {
    return redirect(res, '/images/mock-logo.svg');
  }
  if (path === '/images/mock-logo.svg' && method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Content-Length': Buffer.byteLength(LOGO_SVG) });
    return res.end(LOGO_SVG);
  }
  if (path === '/__mock/info' && method === 'GET') {
    return sendJson(res, 200, {
      publicUrl: PUBLIC_URL,
      nextSunday: ymd(NEXT_SUNDAY),
      brokenPdfSunday: ymd(BROKEN_SUNDAY),
      brokenPdfEventId: EVENTS_BY_ID.get(Number(ymd(BROKEN_SUNDAY).replace(/-/g, '')) * 10 + 1)?.id ?? null,
      noPdfSongId: NO_PDF_SONG.id,
      brokenSongId: BROKEN_SONG.id,
      range: [ymd(RANGE_START), ymd(RANGE_END)],
      events: ALL_EVENTS.length,
    });
  }
}
