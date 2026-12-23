#!/usr/bin/env node
/**
 * Fake ChurchTools server for local development and e2e tests.
 * Dependency free (only `node:` built-ins).
 *
 *   node scripts/mock-churchtools.mjs
 *
 * Env:
 *   MOCK_PORT        listen port (default 4000)
 *   MOCK_PUBLIC_URL  base url used in generated file urls (default http://localhost:4000)
 *   MOCK_RATE_LIMIT  requests allowed per 10 seconds, all others get 429 (default 0 = no limit).
 *                    GET /__mock/rate-limit?max=N changes it while running.
 *
 * Users (password == username):
 *   demo / demo    -> person 1 "Demo User", no 2FA
 *   totp / totp    -> person 2 "Totp User", 2FA, code 123456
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
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const PORT = Number(process.env.MOCK_PORT || 4000);
const PUBLIC_URL = (process.env.MOCK_PUBLIC_URL || 'http://localhost:4000').replace(/\/+$/, '');
const COOKIE_NAME = 'ChurchTools_ct_mock';
const DAY = 86400000;

// ---------------------------------------------------------------------------
// Users & sessions
// ---------------------------------------------------------------------------
const USERS = {
  demo: { password: 'demo', personId: 1, totp: false },
  totp: { password: 'totp', personId: 2, totp: true },
};
const PERSONS = {
  1: { id: 1, firstName: 'Demo', lastName: 'User', email: 'demo@example.org' },
  2: { id: 2, firstName: 'Totp', lastName: 'User', email: 'totp@example.org' },
};
/** token -> { personId, authenticated } */
const sessions = new Map();

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
function getSession(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  return token ? sessions.get(token) : undefined;
}
function isAuthed(req) {
  return getSession(req)?.authenticated === true;
}
function cookieHeader(token, remember = true) {
  const base = `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax`;
  if (!remember) return base; // session cookie
  return `${base}; Expires=${new Date(Date.now() + 30 * DAY).toUTCString()}`;
}

// ---------------------------------------------------------------------------
// Date helpers (all UTC)
// ---------------------------------------------------------------------------
const pad = (n, l = 2) => String(n).padStart(l, '0');
const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const dmy = (d) => `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
const startOfUtcDay = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const mod = (a, n) => ((a % n) + n) % n;

function nextSundayOnOrAfter(date) {
  const d = startOfUtcDay(date);
  return new Date(d.getTime() + mod(7 - d.getUTCDay(), 7) * DAY);
}

const NOW = new Date();
const RANGE_START = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() - 2, 1));
const RANGE_END = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() + 4, 0)); // last day of month +3
const NEXT_SUNDAY = nextSundayOnOrAfter(NOW);
const BROKEN_SUNDAY = nextSundayOnOrAfter(new Date(startOfUtcDay(NOW).getTime() + 21 * DAY));

function weekOffset(sunday) {
  return Math.round((sunday.getTime() - NEXT_SUNDAY.getTime()) / (7 * DAY));
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------
// id = YYYYMMDD * 10 + kind  (1 = Sunday service, 2 = Wednesday worship night)
function makeEvent(day, kind) {
  const id = Number(`${day.getUTCFullYear()}${pad(day.getUTCMonth() + 1)}${pad(day.getUTCDate())}`) * 10 + kind;
  const sunday = kind === 1;
  const start = new Date(day.getTime() + (sunday ? 8 * 3600000 : 17.5 * 3600000));
  const end = new Date(start.getTime() + (sunday ? 90 : 120) * 60000);
  const iso = (d) => d.toISOString().replace('.000Z', 'Z');
  return {
    id,
    name: sunday ? 'Gottesdienst' : 'Lobpreisabend',
    description: sunday ? `Sonntagsgottesdienst vom ${dmy(day)}` : 'Gemeinsamer Lobpreis',
    startDate: iso(start),
    endDate: iso(end),
    // noise fields the app must ignore
    calendar: { id: sunday ? 1 : 2, name: sunday ? 'Gottesdienste' : 'Abende', nameTranslated: sunday ? 'Gottesdienste' : 'Abende', color: sunday ? '#2196f3' : '#e91e63' },
    eventServices: [{ id: id * 10 + 1, serviceId: 1, name: 'Leitung', personId: 1 }],
    isCanceled: false,
    chatStatus: 'none',
  };
}

/** Sunday evening event (kind 3) with its own, shorter agenda. */
function makeYouthEvent(day) {
  const base = makeEvent(day, 1);
  const start = new Date(day.getTime() + 17 * 3600000);
  const iso = (d) => d.toISOString().replace('.000Z', 'Z');
  return {
    ...base,
    id: base.id + 2,
    name: 'Jugendgottesdienst',
    description: 'Jugend-Lobpreis am Abend',
    startDate: iso(start),
    endDate: iso(new Date(start.getTime() + 90 * 60000)),
    eventServices: [{ id: (base.id + 2) * 10 + 1, serviceId: 1, name: 'Leitung', personId: 1 }],
  };
}
const isYouthEvent = (event) => event.id % 10 === 3;
const hasAgenda = (event) => event.id % 10 !== 2;

const ALL_EVENTS = [];
for (let t = RANGE_START.getTime(); t <= RANGE_END.getTime(); t += DAY) {
  const day = new Date(t);
  if (day.getUTCDay() === 0) ALL_EVENTS.push(makeEvent(day, 1), makeYouthEvent(day));
  else if (day.getUTCDay() === 3) ALL_EVENTS.push(makeEvent(day, 2));
}
const EVENTS_BY_ID = new Map(ALL_EVENTS.map((e) => [e.id, e]));

// ---------------------------------------------------------------------------
// Songs
// ---------------------------------------------------------------------------
// Each song: arrangements (>= 2), planned arrangement local index is never 1.
const POOL = [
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
const NO_PDF_SONG = { id: 98, name: 'Nur Beamer', cat: 'Sonstiges', planned: 2, noPdfPlanned: true, pages: 1 };
const BROKEN_SONG = { id: 99, name: 'Broken Song', cat: 'Sonstiges', planned: 2, broken: true, pages: 1 };
const ALL_SONGS = [...POOL, NO_PDF_SONG, BROKEN_SONG];
const SONG_BY_ID = new Map(ALL_SONGS.map((s) => [s.id, s]));

const ARR_NAMES = ['Original', 'Lead Sheet', 'Akustik'];
const arrId = (song, local) => song.id * 10 + local; // local = 1..3
const fileId = (song, local, idx) => song.id * 100 + local * 10 + idx; // idx 0 = .sng, 1 = .pdf, 2 = chords .pdf, 3 = ChordPro
// songs with an even id get a second PDF (chords) in their planned arrangement
const hasChordsPdf = (song, local) => song.id % 2 === 0 && local === song.planned && !song.broken && !song.noPdfPlanned;
// ChordPro files (Live section): every song but "Reckless Love" and the special songs has one in its first
// arrangement ("Original", key G); songs 1-4 also in their planned arrangement. Songs 5-8 thereby test the
// fallback to another arrangement (and the transposition to the planned key).
const hasChordPro = (song, local) => song.id <= 8 && (local === 1 || (local === song.planned && song.id <= 4));
const hash = (id) => crypto.createHash('md5').update(`mock-file-${id}`).digest('hex');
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
      bytes: isPdf ? 1500 + id % 100 : 400,
      mimeType: isPdf ? 'application/pdf' : 'text/plain',
      createdAt: '2024-05-01T10:00:00Z',
    },
  };
}

function makeSong(song) {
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

// ---------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------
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
function songsFor(event) {
  const songs = plannedSongs(event);
  return isYouthEvent(event) ? songs.filter((s) => !s.broken).reverse().slice(0, 3) : songs;
}

function makeAgenda(event) {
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

function agendaSongs(event) {
  const seen = new Set();
  const out = [];
  for (const s of songsFor(event)) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    const raw = makeSong(s);
    // the current files of the song database below: uploads and deletes show up in the agenda, too
    for (const a of raw.arrangements) a.files = syncArrById.get(a.id).arr.fileIds.map((fid) => syncFileOrLink(syncFiles.get(fid)));
    out.push(raw);
  }
  return out;
}

// ---------------------------------------------------------------------------
// PDF generator (hand written PDF 1.4)
// ---------------------------------------------------------------------------
const pdfEscape = (s) =>
  [...String(s)]
    .map((c) => (c.charCodeAt(0) > 255 ? '?' : c))
    .join('')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

/** pages: array of arrays of {font:'F1'|'F2', size, x, y, text} */
function buildPdf(pages) {
  const objects = []; // index 0 => object 1; string content (latin1)
  const pageCount = pages.length;
  const pageObjNum = (i) => 5 + i * 2;
  const kids = pages.map((_, i) => `${pageObjNum(i)} 0 R`).join(' ');
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  pages.forEach((lines, i) => {
    const content = lines
      .map((l) => `BT /${l.font} ${l.size} Tf ${l.x} ${l.y} Td (${pdfEscape(l.text)}) Tj ET`)
      .join('\n');
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageObjNum(i) + 1} 0 R >>`,
    );
    objects.push(`<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`);
  });

  const chunks = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  let offset = chunks[0].length;
  const offsets = [];
  objects.forEach((body, i) => {
    const buf = Buffer.from(`${i + 1} 0 obj\n${body}\nendobj\n`, 'latin1');
    offsets.push(offset);
    offset += buf.length;
    chunks.push(buf);
  });
  const xrefStart = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) xref += `${String(o).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(chunks);
}

function songPdf(song, local) {
  const arrName = ARR_NAMES[local - 1];
  const pages = [];
  for (let p = 1; p <= song.pages; p++) {
    pages.push([
      { font: 'F2', size: 28, x: 72, y: 740, text: song.name },
      { font: 'F1', size: 16, x: 72, y: 705, text: `Arrangement: ${arrName}` },
      { font: 'F1', size: 12, x: 72, y: 680, text: `Kategorie: ${song.cat} - Seite ${p} von ${song.pages}` },
      { font: 'F1', size: 14, x: 72, y: 620, text: '[G]Lorem ipsum dolor sit amet, [D]consetetur sadipscing elitr,' },
      { font: 'F1', size: 14, x: 72, y: 598, text: '[Em]sed diam nonumy eirmod [C]tempor invidunt ut labore.' },
      { font: 'F1', size: 14, x: 72, y: 576, text: '[G]At vero eos et accusam [D]et justo duo dolores.' },
    ]);
  }
  return buildPdf(pages);
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
function sendJson(res, status, body, headers = {}) {
  const buf = Buffer.from(JSON.stringify(body), 'utf8');
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': buf.length, ...headers });
  res.end(buf);
}
const unauthorized = (res) => sendJson(res, 401, { message: 'Session expired!' });

function readJson(req) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 1_000_000) req.destroy();
      else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
let rateLimit = Number(process.env.MOCK_RATE_LIMIT || 0);
let recentRequests = [];
function isOverRateLimit() {
  const now = Date.now();
  recentRequests = recentRequests.filter((t) => now - t < 10_000);
  recentRequests.push(now);
  return rateLimit > 0 && recentRequests.length > rateLimit;
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://mock');
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method;
  if (path === '/__mock/rate-limit') {
    rateLimit = Number(url.searchParams.get('max') || 0);
    recentRequests = [];
    return sendJson(res, 200, { rateLimit });
  }
  if (!path.startsWith('/__mock/') && isOverRateLimit()) return sendJson(res, 429, { message: 'Too many requests' });
  if (await handleSyncRoutes(req, res, url, path, method)) return; // songs & files (sync), see below

  // --- public / non-api -----------------------------------------------------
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
    return sendJson(res, 200, { build: '99999', version: '3.137.0-mock', siteName: 'Mock-Gemeinde Musterstadt', shortName: 'Mock-Gemeinde' });
  }
  if (path === '/logo' && method === 'GET') {
    res.writeHead(302, { Location: '/images/mock-logo.svg' });
    return res.end();
  }
  if (path === '/images/mock-logo.svg' && method === 'GET') {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150" viewBox="0 0 150 150">' +
      '<rect width="150" height="150" rx="24" fill="#0f9d9a"/>' +
      '<text x="75" y="75" font-family="Arial, Helvetica, sans-serif" font-size="64" font-weight="700" fill="#ffffff" text-anchor="middle" dominant-baseline="central">MG</text>' +
      '</svg>';
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Content-Length': Buffer.byteLength(svg) });
    return res.end(svg);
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

  // --- auth -------------------------------------------------------------------
  if (path === '/api/login' && method === 'POST') {
    const body = await readJson(req);
    const user = body && typeof body.username === 'string' ? USERS[body.username] : undefined;
    if (!user || user.password !== body.password) {
      return sendJson(res, 400, {
        message: 'Benutzername oder Passwort ist falsch.',
        translatedMessage: 'Benutzername oder Passwort ist falsch.',
      });
    }
    const token = crypto.randomBytes(24).toString('hex');
    const remember = body.rememberMe === true;
    sessions.set(token, { personId: user.personId, authenticated: !user.totp, remember });
    const headers = { 'Set-Cookie': cookieHeader(token, remember) };
    if (user.totp) {
      return sendJson(res, 200, { data: { status: 'totp', personId: user.personId, message: '2-Factor Authentication activated. TOTP needed.' } }, headers);
    }
    return sendJson(res, 200, { data: { status: 'success', personId: user.personId, redirectTo: '' } }, headers);
  }

  if (path === '/api/login/totp' && method === 'POST') {
    const session = getSession(req);
    if (!session) return unauthorized(res);
    const body = await readJson(req);
    if (!session.authenticated && body && String(body.code) === '123456' && Number(body.personId) === session.personId) {
      session.authenticated = true;
      const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
      return sendJson(res, 200, { data: { status: 'success' } }, { 'Set-Cookie': cookieHeader(token, session.remember) });
    }
    return sendJson(res, 400, { message: 'Code ungültig' });
  }

  if (path === '/api/csrftoken' && method === 'GET') return sendJson(res, 200, { data: 'mock-csrf' });

  // --- authenticated API ------------------------------------------------------
  if (path.startsWith('/api/')) {
    const session = getSession(req);
    if (!session || !session.authenticated) {
      // like ChurchTools: whoami answers 200 with the anonymous person
      if (path === '/api/whoami' && method === 'GET') return sendJson(res, 200, { data: { id: -1, firstName: '', lastName: '' } });
      return unauthorized(res);
    }

    if (path === '/api/whoami' && method === 'GET') return sendJson(res, 200, { data: PERSONS[session.personId] });

    if (path === '/api/events' && method === 'GET') {
      const from = url.searchParams.get('from');
      const to = url.searchParams.get('to');
      const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 10));
      const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
      const backward = url.searchParams.get('direction') === 'backward';
      // like ChurchTools: with `direction` the result is paged and `to` is ignored
      const directional = url.searchParams.has('direction');
      let list = ALL_EVENTS.filter((e) => {
        const d = e.startDate.slice(0, 10);
        return (!from || d >= from) && (!to || directional || d <= to);
      });
      if (url.searchParams.get('include') !== 'eventServices') list = list.map((e) => ({ ...e, eventServices: undefined }));
      if (backward) list = [...list].reverse();
      const total = list.length;
      const lastPage = Math.max(1, Math.ceil(total / limit));
      const data = list.slice((page - 1) * limit, page * limit);
      return sendJson(res, 200, { data, meta: { count: total, pagination: { total, limit, current: page, lastPage } } });
    }

    const single = path.match(/^\/api\/events\/(\d+)$/);
    if (single && method === 'GET') {
      const event = EVENTS_BY_ID.get(Number(single[1]));
      return event ? sendJson(res, 200, { data: event }) : sendJson(res, 404, { message: 'Event not found' });
    }

    // --- agenda export (SongBeamer) ---------------------------------------------
    const exp = path.match(/^\/api\/agendas\/(\d+)\/export$/);
    if (exp && method === 'POST') {
      if (req.headers['csrf-token'] !== 'mock-csrf') return sendJson(res, 403, { message: 'CSRF-Token invalid' });
      const event = EVENTS_BY_ID.get(Number(exp[1])); // agenda id == event id in this mock
      if (!event || !hasAgenda(event)) return sendJson(res, 404, { message: 'Agenda not found' });
      const target = url.searchParams.get('target');
      if (target !== 'SONG_BEAMER') return sendJson(res, 400, { message: `Unsupported export target ${target}` });
      await readJson(req); // options (appendArrangement, exportSongs, withCategory) are ignored
      return sendJson(res, 200, { data: { url: `${PUBLIC_URL}/?q=public/agendaexport&id=${event.id}&target=SONG_BEAMER` } });
    }

    const m = path.match(/^\/api\/events\/(\d+)\/agenda(\/songs)?$/);
    if (m && method === 'GET') {
      const event = EVENTS_BY_ID.get(Number(m[1]));
      if (!event) return sendJson(res, 404, { message: 'Event not found' });
      if (!hasAgenda(event)) return sendJson(res, 404, { message: 'Agenda not found' });
      return sendJson(res, 200, { data: m[2] ? agendaSongs(event) : makeAgenda(event) });
    }
  }

  return sendJson(res, 404, { message: 'Not found' });
}

// ---------------------------------------------------------------------------
// SongBeamer export (ZIP written with node:zlib only)
// ---------------------------------------------------------------------------
function sngFile(song) {
  const arr = ARR_NAMES[song.planned - 1];
  return [
    '#LangCount=1',
    `#Title=${song.name}`,
    `#Arrangement=${arr}`,
    '#Editor=Mock ChurchTools',
    '---',
    'Strophe 1',
    'Lorem ipsum dolor sit amet,',
    'consetetur sadipscing elitr,',
    'sed diam nonumy eirmod tempor.',
    '---',
    'Refrain',
    'At vero eos et accusam',
    'et justo duo dolores et ea rebum.',
    '',
  ].join('\r\n');
}

const colString = (s) => `'${String(s).replace(/'/g, "''")}'`;

function scheduleCol(agenda) {
  const lines = ['object AblaufPlanItems: TAblaufPlanItems', '  items = <'];
  for (const item of agenda.items) {
    lines.push('    item');
    lines.push(`      Caption = ${colString(item.title)}`);
    if (item.type === 'song' && item.song) {
      lines.push('      Color = clBlue');
      lines.push(`      FileName = ${colString(`${item.song.title}.sng`)}`);
    } else {
      lines.push(item.type === 'header' ? '      Color = clMaroon' : '      Color = clBlack');
    }
    lines.push('    end');
  }
  lines[lines.length - 1] += '>';
  lines.push('end', '');
  return lines.join('\r\n');
}

/** Minimal ZIP writer (deflate, UTF-8 names). entries: [{ name, data: Buffer }] */
function buildZip(entries) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const packed = zlib.deflateRawSync(data);
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 file name
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10); // time
    local.writeUInt16LE(0x21, 12); // date 1980-01-01
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    parts.push(local, nameBuf, packed);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0x21, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(packed.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, nameBuf);
    offset += local.length + nameBuf.length + packed.length;
  }
  const cdBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cdBuf, end]);
}

function handleAgendaExportDownload(req, res, url) {
  if (!isAuthed(req)) {
    res.writeHead(302, { Location: '/?q=login' });
    return res.end();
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

// ChordPro text of a mock song. The lyrics are placeholders (no real song texts); the chords follow the usual
// I-V-vi-IV progressions in the arrangement's key, so transposing and the capo can be tried out.
const NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
function chordProText(song, local) {
  const keyRoot = [7, 2, 9][local - 1]; // G, D, A as in makeSong
  const german = song.id === 6; // one song in German chord names (H instead of B)
  const n = (deg, q = '') => {
    let name = NOTES[(keyRoot + deg) % 12];
    if (german) name = name === 'B' ? 'H' : name === 'Bb' ? 'B' : name;
    return name + q;
  };
  const I = n(0), IV = n(5), V = n(7), vi = n(9, 'm'), ii = n(2, 'm'), V7 = n(7, '7'), IVmaj = n(5, 'maj7');
  const Vsl = `${n(7)}/${n(11)}`;
  /** Many more verses, choruses, a bridge, a tab and a pre-chorus: a song that needs many pages. */
  function longPart() {
    return [
      '{start_of_bridge: Pre-Chorus}',
      `[${IV}]Ein Pre-Chorus mit [${V}]steigender Spannung, [${vi}]Zeile für Zei[${V}]le`,
      `[${IV}]bis zum nächsten [${V}]Refrain [${V7}]`,
      '{end_of_bridge}',
      '',
      ...Array.from({ length: 10 }, (_, v) => [
        `{start_of_verse: Verse ${v + 3}}`,
        `[${I}]Strophe ${v + 3}, erste Zeile mit [${V}]etwas mehr Text als [${vi}]sonst, damit sie [${IV}]umbricht`,
        `die [${I}]zweite Zeile [${Vsl}]geht hier [${vi}]weiter und [${IV}]weiter`,
        `[${ii}]dritte Zeile, [${IV}]kurz`,
        `und die [${IV}]vierte Zeile [${V}]führt zu[${V7}]rück zum [${I}]Anfang`,
        '{end_of_verse}',
        '',
        ...(v % 2 === 1
          ? ['{start_of_chorus: Chorus 2}', `[${IV}]Ein zweiter Re[${I}]frain, [${V}]länger als der [${vi}]erste`, `[${IV}]mit vier [${I}]Zeilen [${V}]Text`, `[${IV}]und noch ei[${I}]ner [${V}]Zeile`, `[${ii}]bis zum [${V}]Schluss[${I}]akkord`, '{end_of_chorus}', '']
          : ['{chorus}', '']),
      ]).flat(),
      '{start_of_tab: Riff}',
      'e|-----------------|-----------------|',
      'B|-----3-----3-----|-----3-----3-----|',
      'G|---0---0-----0---|---0---0-----0---|',
      'D|-----------------|-----------------|',
      'A|-----------------|-----------------|',
      'E|-3---------------|-3---------------|',
      '{end_of_tab}',
      '',
    ];
  }
  const capo = song.id === 4 && local === 1 ? 2 : 0;
  // the planned file of "Amazing Grace" states no key, tempo and time: the editor adds them from the arrangement
  const noDetails = song.id === 1 && local === song.planned;
  const lines = [
    `{title: ${song.name}}`,
    '{artist: Mock Autor, Zweiter Autor}',
    ...(noDetails ? [] : [`{key: ${n(0)}}`]),
    ...(capo ? [`{capo: ${capo}}`] : []),
    ...(noDetails ? [] : ['{tempo: 72}', '{time: 4/4}']),
    `{copyright: ${2000 + song.id} Mock Music Publishing}`,
    `{ccli: ${7000000 + song.id}}`,
    '',
    '{comment: Intro}',
    `[${I}] [${V}] [${vi}] [${IV}]`,
    '',
    '{start_of_verse: Verse 1}',
    `[${I}]Hier steht die [${V}]erste Zeile der [${vi}]Strophe [${IV}]`,
    `und [${I}]hier die zweite, sie [${Vsl}]ist ein [${vi}]wenig län[${IV}]ger als die erste`,
    `die [${ii}]dritte Zeile [${IV}]führt zum [${V}]Re[${V7}]frain`,
    '{end_of_verse}',
    '',
    '{start_of_chorus}',
    `[${IV}]Das ist der Re[${I}]frain, er [${V}]wird oft gesun[${vi}]gen`,
    `[${IV}]Platz für [${I}]Text, der [${V}]Melodie ent[${I}]lang`,
    '{end_of_chorus}',
    '',
    'Verse 2',
    `[${I}]Die zweite Strophe [${V}]kommt ohne Ab[${vi}]schnitts-Anweisung [${IV}]aus`,
    `und [${I}]steht unter einer [${V}]Überschrift als [${IV}]Text`,
    '',
    '{chorus}',
    '',
    ...(song.id % 2 === 1
      ? ['Bridge', `[${IVmaj}]Eine Bridge mit [${I}]anderen [${V}]Akkorden`, `[${IVmaj}]und einem [${V}]Halt [N.C.]`, '{comment_italic: 2x wiederholen}', '']
      : []),
    // "Heilig, heilig, heilig" is a very long song, to see how the Live view pages through it
    ...(song.id === 8 ? longPart() : []),
    '{comment_box: Schluss: langsamer werden}',
    `[${IV}] [${V}] [${I}]`,
  ];
  return lines.join('\n') + '\n';
}

function handleFileDownload(req, res, url) {
  if (!isAuthed(req)) {
    res.writeHead(302, { Location: '/?q=login' });
    return res.end();
  }
  const id = Number(url.searchParams.get('id'));
  const song = SONG_BY_ID.get(Math.floor(id / 100));
  const local = Math.floor(id / 10) % 10;
  const idx = id % 10;
  if (!song || local < 1 || local > 3 || (local === 3 && song.planned !== 3) || idx > 3 || (idx === 2 && !hasChordsPdf(song, local)) || (idx === 3 && !hasChordPro(song, local))) {
    return sendJson(res, 404, { message: 'File not found' });
  }
  if (idx === 3) {
    const cho = Buffer.from(chordProText(song, local), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': cho.length });
    return res.end(cho);
  }
  if (idx === 0) {
    const sng = Buffer.from(`#LangCount=1\r\n#Title=${song.name}\r\n#Arrangement=${ARR_NAMES[local - 1]}\r\n---\r\nMock song file\r\n`, 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': sng.length });
    return res.end(sng);
  }
  if (song.noPdfPlanned && local === song.planned) return sendJson(res, 404, { message: 'File not found' });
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

// ---------------------------------------------------------------------------
// --- songs & files (sync) ---
// Song database for the song synchronization (settings page of the app):
//   GET    /api/songs?page=&limit=            all songs (paginated, like ChurchTools)
//   GET    /api/songs/{id}                    one song
//   GET    /api/files/song_arrangement/{id}   files of an arrangement (with file ids)
//   POST   /api/files/song_arrangement/{id}   multipart upload (field files[]), needs CSRF-Token
//   DELETE /api/files/{id}                    delete a file, needs CSRF-Token
//   GET    /__mock/songs                      info about the generated songs
//   GET    /__mock/touch?count=N              "edit" N .sng files in ChurchTools (newer modifiedDate)
//   GET    /__mock/expire-sessions            log everybody out (tests "Sitzung abgelaufen")
//   GET    /api/permissions/global           view + edit songcategory (user "viewer" / "viewer": view only)
// Song files carry meta.modifiedDate (like ChurchTools); uploads/deletes live in memory only.
// Env: MOCK_SONG_COUNT (default 1500 generated songs), MOCK_SONGS_PAGE_DELAY_MS (default 200),
//      MOCK_FILE_DELAY_MS (default 20) - the delays make the sync progress visible.
//      MOCK_FILE_FAIL_RATE (default 0, e.g. 0.05) answers that share of file downloads with 503.
// ---------------------------------------------------------------------------
const SYNC_SONG_COUNT = Math.max(0, Number(process.env.MOCK_SONG_COUNT ?? 1500));
const SYNC_PAGE_DELAY_MS = Number(process.env.MOCK_SONGS_PAGE_DELAY_MS ?? 200);
const SYNC_FILE_DELAY_MS = Number(process.env.MOCK_FILE_DELAY_MS ?? 20);
const SYNC_FILE_FAIL_RATE = Number(process.env.MOCK_FILE_FAIL_RATE ?? 0);
const SYNC_CSRF_TOKEN = 'mock-csrf';

// a user who may only view songs (no "edit songcategory"): viewer / viewer
USERS.viewer = { password: 'viewer', personId: 3, totp: false };
PERSONS[3] = { id: 3, firstName: 'Viewer', lastName: 'User', email: 'viewer@example.org' };
// a band with the same permissions, to see how requests of several users are shared: band1 / band1 ... band8 / band8
for (let i = 1; i <= 8; i++) {
  USERS[`band${i}`] = { password: `band${i}`, personId: 10 + i, totp: false };
  PERSONS[10 + i] = { id: 10 + i, firstName: `Band ${i}`, lastName: 'User', email: `band${i}@example.org` };
}
const syncCanEdit = (session) => session.personId !== 3;
const syncIso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const syncSleep = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

const SYNC_TITLE_A = [
  'Du bist', 'Ich will', 'Wir loben', 'Komm,', 'Halleluja,', 'Groß ist', 'Ewig ist', 'Heilig ist', 'Dein ist', 'Hoch erhoben',
  'Gnädig ist', 'Treu ist', 'Wunderbar ist', 'Allein', 'Wir preisen', 'Ich danke', 'Lobt', 'Singt für', 'Vertraut auf', 'Folgt',
  'Sucht', 'Erhebt', 'Seht auf', 'Wir brauchen', 'Mein Herz für', 'Ich sehne mich nach', 'Du allein bist', 'Ehre sei', 'Friede durch', 'Hoffnung in',
  'Stark ist', 'Nah ist', 'Gut ist', 'Ich bete an', 'Wir feiern', 'Jubelt für', 'Bei dir ist', 'Mit dir ist', 'Für immer', 'Herrlich ist',
];
const SYNC_TITLE_B = [
  'mein Gott', 'der Herr', 'unser König', 'das Lamm', 'der Hirte', 'mein Retter', 'der Vater', 'der Heiland', 'Jesus Christus', 'mein Erlöser',
  'der Fels', 'das Licht', 'der Höchste', 'mein Freund', 'der Ewige', 'der Schöpfer', 'mein Trost', 'der Friedefürst', 'die Liebe', 'die Gnade',
  'die Wahrheit', 'das Leben', 'der Weg', 'mein Halt', 'meine Burg', 'mein Schild', 'die Quelle', 'das Brot', 'der Morgenstern', 'der Löwe',
  'mein Licht', 'mein Lied', 'meine Stärke', 'mein Heil', 'die Hoffnung', 'die Freude', 'der Sieger', 'der Auferstandene', 'Immanuel', 'der Gute',
];
const SYNC_CATEGORIES = ['Lobpreis', 'Anbetung', 'Choräle', 'Klassiker', 'Kinderlieder', 'Weihnachten', 'Ostern', 'Jugend'];

/** fileId -> { id, name, songId, arrangementId, kind: 'original'|'generated'|'upload', createdDate, modifiedDate, version, content? } */
const syncFiles = new Map();
/** songs in id order: { id, name, category: { id, name }, arrangements: [{ id, name, isDefault, keyOfArrangement, fileIds: [] }] } */
const syncSongs = [];
const syncSongById = new Map();
const syncArrById = new Map();
const syncDeleted = new Set();
const syncTouched = [];
let syncNextUploadId = 900000000;

function syncAddSong(song) {
  syncSongs.push(song);
  syncSongById.set(song.id, song);
  for (const arr of song.arrangements) syncArrById.set(arr.id, { song, arr });
}

// the songs of the agenda part keep their deterministic files (served by handleFileDownload)
for (const s of ALL_SONGS) {
  const raw = makeSong(s);
  syncAddSong({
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
        syncFiles.set(f.meta.id, { id: f.meta.id, name: f.name, songId: raw.id, arrangementId: a.id, kind: 'original', createdDate: '2024-05-01T10:00:00Z', modifiedDate: '2024-05-01T10:00:00Z', version: 1 });
        return f.meta.id;
      }),
    })),
  });
}

/** Deterministic title of generated song i (unique for the first 1600, numbered afterwards). */
function syncTitle(i) {
  const combos = SYNC_TITLE_A.length * SYNC_TITLE_B.length;
  const k = i % combos;
  const base = `${SYNC_TITLE_A[k % SYNC_TITLE_A.length]} ${SYNC_TITLE_B[Math.floor(k / SYNC_TITLE_A.length)]}`;
  return i < combos ? base : `${base} ${Math.floor(i / combos) + 1}`;
}

const SYNC_SPECIAL_TITLES = { 1: 'Wer ist wie du?', 2: 'Ehre/Preis sei dir', 4: 'Heilig: Lied der Engel' };
for (let i = 0; i < SYNC_SONG_COUNT; i++) {
  const id = 1000 + i;
  // a few songs share the title (and therefore the file name) of an earlier song => duplicate file names
  let name = i % 250 === 7 && i > 10 ? syncTitle(i - 5) : syncTitle(i);
  if (SYNC_SPECIAL_TITLES[i]) name = SYNC_SPECIAL_TITLES[i]; // characters that are invalid in file names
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
      syncFiles.set(fileId, { id: fileId, name: f.name, songId: id, arrangementId: arrId, kind: 'generated', createdDate: syncIso(created), modifiedDate: syncIso(modified), version: 1 });
      return fileId;
    });
    arrangements.push({ id: arrId, name: local === 1 ? 'Standard' : 'Akustik', isDefault: local === 1, keyOfArrangement: ['C', 'D', 'E', 'G', 'A'][i % 5], fileIds });
  }
  const catIdx = i % SYNC_CATEGORIES.length;
  syncAddSong({ id, name, category: { id: 100 + catIdx, name: SYNC_CATEGORIES[catIdx] }, arrangements });
}

const syncFileMeta = (f) => ({ createdDate: f.createdDate, createdPerson: { id: 1 }, modifiedDate: f.modifiedDate, modifiedPerson: { id: 1 } });
const syncFileUrl = (f) => `${PUBLIC_URL}/?q=public/filedownload&id=${f.id}&filename=${hash(`${f.id}-${f.version}`)}`;

/** File as embedded in a song (schema FileOrLink: no id, no size). */
const syncFileOrLink = (f) => ({ domainType: 'song_arrangement', domainId: f.arrangementId, name: f.name, filename: hash(`${f.id}-${f.version}`), fileUrl: syncFileUrl(f), meta: syncFileMeta(f) });

function syncContent(f) {
  if (f.content) return { body: f.content, type: 'application/octet-stream' };
  const song = syncSongById.get(f.songId);
  if (f.name.toLowerCase().endsWith('.pdf')) {
    const pdf = buildPdf([[
      { font: 'F2', size: 28, x: 72, y: 740, text: song.name },
      { font: 'F1', size: 14, x: 72, y: 700, text: `Kategorie: ${song.category.name} - Version ${f.version}` },
    ]]);
    return { body: pdf, type: 'application/pdf' };
  }
  const text = `#LangCount=1\r\n#Title=${song.name}\r\n#Editor=Mock ChurchTools\r\n#Version=${f.version}\r\n---\r\n${song.name}\r\nStrophe 1, Zeile 1\r\nStrophe 1, Zeile 2\r\n---\r\nRefrain, Zeile 1\r\nRefrain, Zeile 2 (Version ${f.version})\r\n`;
  return { body: Buffer.from(text, 'utf8'), type: 'text/plain; charset=utf-8' };
}

/** CtFile as returned by /files/{domainType}/{id} and the upload. */
const syncCtFile = (f) => ({
  id: f.id,
  domainType: 'song_arrangement',
  domainIdentifier: String(f.arrangementId),
  name: f.name,
  filename: hash(`${f.id}-${f.version}`),
  securityLevelId: 1,
  size: syncContent(f).body.length,
  imageUrl: null,
  fileUrl: syncFileUrl(f),
  meta: syncFileMeta(f),
});

function syncSongJson(song) {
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
      files: a.fileIds.map((fid) => syncFileOrLink(syncFiles.get(fid))),
      meta: { createdDate: '2023-01-01T09:00:00Z', modifiedDate: '2024-01-01T09:00:00Z' },
    })),
    meta: { createdDate: '2023-01-01T09:00:00Z', modifiedDate: '2024-01-01T09:00:00Z' },
  };
}

function syncReadBody(req, max) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > max) req.destroy();
      else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', () => resolve(null));
  });
}

const syncCsrfOk = (req) => req.headers['csrf-token'] === SYNC_CSRF_TOKEN;
const syncCsrfInvalid = (res) => sendJson(res, 401, { message: 'CSRF-Token is invalid', translatedMessage: 'CSRF-Token ist ungültig' });

/** Returns true when the request was handled here. */
async function handleSyncRoutes(req, res, url, path, method) {
  // public mock helpers
  if (path === '/__mock/songs' && method === 'GET') {
    const names = new Map();
    for (const f of syncFiles.values()) if (!syncDeleted.has(f.id)) names.set(f.name.toLowerCase(), (names.get(f.name.toLowerCase()) ?? 0) + 1);
    return sendJson(res, 200, {
      songs: syncSongs.length,
      files: syncFiles.size - syncDeleted.size,
      sngFiles: [...syncFiles.values()].filter((f) => !syncDeleted.has(f.id) && f.name.toLowerCase().endsWith('.sng')).length,
      duplicateNames: [...names].filter(([, n]) => n > 1).map(([name]) => name),
      specialNames: Object.values(SYNC_SPECIAL_TITLES),
      touched: syncTouched,
    });
    return true;
  }
  if (path === '/__mock/expire-sessions' && method === 'GET') {
    const count = sessions.size;
    sessions.clear(); // every ChurchTools login ends => the app gets 401
    sendJson(res, 200, { expired: count });
    return true;
  }
  if (path === '/__mock/touch' && method === 'GET') {
    const count = Math.min(200, Math.max(1, Number(url.searchParams.get('count')) || 10));
    const candidates = [...syncFiles.values()].filter((f) => !syncDeleted.has(f.id) && f.kind === 'generated' && f.name.endsWith('.sng'));
    const touched = [];
    const step = Math.max(1, Math.floor(candidates.length / count));
    const start = syncTouched.length % step;
    for (let k = 0; k < count && start + k * step < candidates.length; k++) {
      const f = candidates[start + k * step];
      f.version++;
      f.modifiedDate = syncIso(Date.now());
      touched.push(f.name);
    }
    syncTouched.push(...touched);
    sendJson(res, 200, { touched });
    return true;
  }

  // file downloads of generated / uploaded files (the agenda songs' files fall through)
  if (path === '/' && method === 'GET' && url.searchParams.get('q') === 'public/filedownload') {
    const id = Number(url.searchParams.get('id'));
    const f = syncFiles.get(id);
    if (!f || (f.kind === 'original' && f.version === 1 && !syncDeleted.has(id))) return false;
    if (!isAuthed(req)) {
      res.writeHead(302, { Location: '/?q=login' });
      res.end();
      return true;
    }
    if (syncDeleted.has(id)) { sendJson(res, 404, { message: 'File not found' }); return true; }
    await syncSleep(SYNC_FILE_DELAY_MS);
    if (SYNC_FILE_FAIL_RATE > 0 && Math.random() < SYNC_FILE_FAIL_RATE) {
      sendJson(res, 503, { message: 'Service unavailable (mock)' });
      return true;
    }
    const { body, type } = syncContent(f);
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length });
    res.end(body);
    return true;
  }

  const isSongs = path === '/api/songs' || path.startsWith('/api/songs/');
  const isFiles = path.startsWith('/api/files/');
  const isPermissions = path === '/api/permissions/global';
  if (!isSongs && !isFiles && !isPermissions) return false;
  const session = getSession(req);
  if (!session || !session.authenticated) {
    // like ChurchTools: without a login this is no 401 but the (empty) rights of the anonymous user
    if (isPermissions && method === 'GET') {
      sendJson(res, 200, { data: { churchservice: { 'view songcategory': [], 'edit songcategory': [], 'view song statistics': false } } });
    } else unauthorized(res);
    return true;
  }

  if (isPermissions && method === 'GET') {
    // like ChurchTools: lists of song category ids (only the keys the app reads)
    const categories = [...new Set(syncSongs.map((s) => s.category.id))].sort((a, b) => a - b);
    sendJson(res, 200, {
      data: {
        churchservice: {
          'view songcategory': categories,
          'edit songcategory': syncCanEdit(session) ? categories : [],
          'view song statistics': false,
        },
      },
    });
    return true;
  }

  if (path === '/api/songs' && method === 'GET') {
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 10));
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    await syncSleep(SYNC_PAGE_DELAY_MS);
    const total = syncSongs.length;
    const data = syncSongs.slice((page - 1) * limit, page * limit).map(syncSongJson);
    const lastPage = Math.max(1, Math.ceil(total / limit));
    sendJson(res, 200, { data, meta: { count: data.length, all: total, pagination: { total, limit, current: page, lastPage } } });
    return true;
  }

  const songMatch = path.match(/^\/api\/songs\/(\d+)$/);
  if (songMatch && method === 'GET') {
    const song = syncSongById.get(Number(songMatch[1]));
    if (!song) { sendJson(res, 404, { message: 'Song not found' }); return true; }
    sendJson(res, 200, { data: syncSongJson(song) });
    return true;
  }

  const arrMatch = path.match(/^\/api\/files\/song_arrangement\/(\d+)$/);
  if (arrMatch) {
    const entry = syncArrById.get(Number(arrMatch[1]));
    if (!entry) { sendJson(res, 404, { message: 'Arrangement not found' }); return true; }
    if (method === 'GET') { sendJson(res, 200, { data: entry.arr.fileIds.map((fid) => syncCtFile(syncFiles.get(fid))) }); return true; }
    if (method === 'POST') {
      if (!syncCsrfOk(req)) { syncCsrfInvalid(res); return true; }
      if (!syncCanEdit(session)) { sendJson(res, 403, { message: 'Keine Berechtigung (edit songcategory)' }); return true; }
      const body = await syncReadBody(req, 25 * 1024 * 1024);
      if (!body) { sendJson(res, 400, { message: 'Upload failed' }); return true; }
      let form;
      try {
        form = await new Response(body, { headers: { 'content-type': String(req.headers['content-type'] || '') } }).formData();
      } catch {
        sendJson(res, 400, { message: 'validation.domainfiles' });
        return true;
      }
      const uploads = form.getAll('files[]').filter((v) => typeof v === 'object' && v !== null && 'arrayBuffer' in v);
      if (uploads.length === 0) { sendJson(res, 400, { message: 'validation.domainfiles' }); return true; }
      const created = [];
      for (const upload of uploads) {
        const now = syncIso(Date.now());
        const f = {
          id: syncNextUploadId++,
          name: upload.name || 'upload',
          songId: entry.song.id,
          arrangementId: entry.arr.id,
          kind: 'upload',
          createdDate: now,
          modifiedDate: now,
          version: 1,
          content: Buffer.from(await upload.arrayBuffer()),
        };
        syncFiles.set(f.id, f);
        entry.arr.fileIds.push(f.id); // like ChurchTools: an upload with an existing name adds a second file
        created.push(syncCtFile(f));
      }
      sendJson(res, 200, { data: created, meta: { count: created.length } });
      return true;
    }
  }

  const delMatch = path.match(/^\/api\/files\/(\d+)$/);
  if (delMatch && method === 'DELETE') {
    if (!syncCsrfOk(req)) { syncCsrfInvalid(res); return true; }
    if (!syncCanEdit(session)) { sendJson(res, 403, { message: 'Keine Berechtigung (edit songcategory)' }); return true; }
    const id = Number(delMatch[1]);
    const f = syncFiles.get(id);
    if (!f || syncDeleted.has(id)) { sendJson(res, 404, { message: 'File not found' }); return true; }
    syncDeleted.add(id);
    const arr = syncArrById.get(f.arrangementId)?.arr;
    if (arr) arr.fileIds = arr.fileIds.filter((fid) => fid !== id);
    res.writeHead(204);
    res.end();
    return true;
  }

  sendJson(res, 404, { message: 'Not found' });
  return true;
}
// --- end of songs & files (sync) ---

const server = http.createServer((req, res) => {
  const started = Date.now();
  res.on('finish', () => {
    const u = new URL(req.url, 'http://mock');
    console.log(`${new Date().toISOString()} ${req.method} ${u.pathname}${u.search} -> ${res.statusCode} (${Date.now() - started}ms)`);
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
