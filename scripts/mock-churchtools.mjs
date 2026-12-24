#!/usr/bin/env node
/**
 * Fake ChurchTools server for local development and e2e tests.
 * Dependency free (only `node:` built-ins). The parts are in mock/, the endpoints in mock/routes/.
 *
 *   node scripts/mock-churchtools.mjs
 *
 * Env:
 *   MOCK_PORT        listen port (default 4000)
 *   MOCK_PUBLIC_URL  base url used in generated file urls (default http://localhost:4000)
 *   MOCK_RATE_LIMIT  requests allowed per 10 seconds, all others get 429 (default 0 = no limit).
 *                    GET /__mock/rate-limit?max=N changes it while running.
 *   MOCK_SONG_COUNT  generated songs for the song synchronization (default 1500)
 *   MOCK_SONGS_PAGE_DELAY_MS (default 200), MOCK_FILE_DELAY_MS (default 20): make the sync progress visible
 *   MOCK_FILE_FAIL_RATE  (default 0, e.g. 0.05) answers that share of file downloads with 503
 *
 * Users (password == username):
 *   demo / demo    -> person 1 "Demo User", no 2FA
 *   totp / totp    -> person 2 "Totp User", 2FA, code 123456
 *   viewer / viewer -> person 3, may view songs but not edit them
 *   band1 / band1 ... band8 / band8 -> a band with the permissions of demo
 *
 * Generated data (relative to "now", UTC based):
 *   - every Sunday    08:00Z "Gottesdienst"   (has an agenda)
 *   - every Wednesday 17:30Z "Lobpreisabend"  (NO agenda -> 404)
 *   - range: start of current month -2 months .. end of current month +3 months
 *
 * Special agendas (see the startup log / GET /__mock/info for the concrete dates):
 *   - "broken" Sunday: the first Sunday on/after today + 21 days. Its agenda contains the song
 *     "Broken Song" (id 99) whose planned arrangement's PDF is served with
 *     Content-Type application/pdf but contains garbage bytes (not a PDF).
 *   - "no-pdf" song "Nur Beamer" (id 98): planned arrangement only has an .sng file. It is part of
 *     every Sunday agenda whose week offset (relative to the next Sunday on/after today) is a
 *     multiple of 3, i.e. the next upcoming Sunday, +3 weeks (that is the broken Sunday too), ...
 *   - "duplicate": on Sundays with an even week offset the first song is planned a second time.
 *   - every Sunday also has an evening "Jugendgottesdienst" (17:00Z) with its own agenda, so a day
 *     with two agendas can be exported as one SongBeamer ZIP.
 *
 * SongBeamer export: POST /api/agendas/{id}/export?target=SONG_BEAMER (needs the CSRF-Token header)
 * returns a download url for a ZIP with "Schedule.col" and one .sng file per planned song.
 *
 * Every song has >= 2 arrangements and the PLANNED arrangement is never the first one.
 */
import http from 'node:http';
import { PORT, PUBLIC_URL } from './mock/config.mjs';
import { BROKEN_SUNDAY, NEXT_SUNDAY, RANGE_END, RANGE_START, ymd } from './mock/dates.mjs';
import { ALL_EVENTS } from './mock/events.mjs';
import { sendJson } from './mock/http.mjs';
import { authRoutes } from './mock/routes/authRoutes.mjs';
import { eventRoutes } from './mock/routes/eventRoutes.mjs';
import { isOverRateLimit, mockRoutes } from './mock/routes/mockRoutes.mjs';
import { publicRoutes } from './mock/routes/publicRoutes.mjs';
import { songRoutes } from './mock/routes/songRoutes.mjs';

/** Tried in this order, until one of them has answered the request. */
const ROUTES = [mockRoutes, songRoutes, publicRoutes, authRoutes, eventRoutes];

async function handle(req, res) {
  const url = new URL(req.url, 'http://mock');
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (!path.startsWith('/__mock/') && isOverRateLimit()) return sendJson(res, 429, { message: 'Too many requests' });
  for (const route of ROUTES) {
    await route({ req, res, url, path, method: req.method });
    if (res.writableEnded) return;
  }
  sendJson(res, 404, { message: 'Not found' });
}

const server = http.createServer((req, res) => {
  const started = Date.now();
  res.on('finish', () => {
    const u = new URL(req.url, 'http://mock');
    console.log(
      `${new Date().toISOString()} ${req.method} ${u.pathname}${u.search} -> ${res.statusCode} (${Date.now() - started}ms)`,
    );
  });
  handle(req, res).catch((err) => {
    console.error('mock error', err);
    if (!res.headersSent) sendJson(res, 500, { message: 'Mock server error' });
    else res.end();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Mock ChurchTools listening on http://0.0.0.0:${PORT} (public url ${PUBLIC_URL})`);
  console.log(`  users: demo/demo, totp/totp (code 123456)`);
  console.log(`  events: ${ymd(RANGE_START)} .. ${ymd(RANGE_END)} (${ALL_EVENTS.length} events)`);
  console.log(`  next Sunday (no-PDF song "Nur Beamer" in agenda): ${ymd(NEXT_SUNDAY)}`);
  console.log(`  BROKEN PDF Sunday (song "Broken Song"): ${ymd(BROKEN_SUNDAY)}`);
});
