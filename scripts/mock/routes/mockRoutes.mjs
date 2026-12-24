// Helpers for tests:
//   GET /__mock/rate-limit?max=N   requests allowed per 10 seconds from now on (0: no limit)
//   GET /__mock/songs              info about the generated songs
//   GET /__mock/touch?count=N      "edit" N .sng files in ChurchTools (newer modifiedDate)
//   GET /__mock/expire-sessions    log everybody out (tests "Sitzung abgelaufen")

import { RATE_LIMIT } from '../config.mjs';
import { dbFiles, dbSongs, deletedFiles, touchedFiles } from '../database.mjs';
import { isoSeconds } from '../dates.mjs';
import { sendJson } from '../http.mjs';
import { SPECIAL_TITLES } from '../titles.mjs';
import { sessions } from '../users.mjs';

let rateLimit = RATE_LIMIT;
let recentRequests = [];
export function isOverRateLimit() {
  const now = Date.now();
  recentRequests = recentRequests.filter((t) => now - t < 10_000);
  recentRequests.push(now);
  return rateLimit > 0 && recentRequests.length > rateLimit;
}

export function mockRoutes({ res, url, path, method }) {
  if (path === '/__mock/rate-limit') {
    rateLimit = Number(url.searchParams.get('max') || 0);
    recentRequests = [];
    return sendJson(res, 200, { rateLimit });
  }
  if (path === '/__mock/songs' && method === 'GET') {
    const names = new Map();
    for (const f of dbFiles.values())
      if (!deletedFiles.has(f.id)) names.set(f.name.toLowerCase(), (names.get(f.name.toLowerCase()) ?? 0) + 1);
    return sendJson(res, 200, {
      songs: dbSongs.length,
      files: dbFiles.size - deletedFiles.size,
      sngFiles: [...dbFiles.values()].filter((f) => !deletedFiles.has(f.id) && f.name.toLowerCase().endsWith('.sng'))
        .length,
      duplicateNames: [...names].filter(([, n]) => n > 1).map(([name]) => name),
      specialNames: Object.values(SPECIAL_TITLES),
      touched: touchedFiles,
    });
  }
  if (path === '/__mock/expire-sessions' && method === 'GET') {
    const count = sessions.size;
    sessions.clear(); // every ChurchTools login ends => the app gets 401
    return sendJson(res, 200, { expired: count });
  }
  if (path === '/__mock/touch' && method === 'GET') {
    const count = Math.min(200, Math.max(1, Number(url.searchParams.get('count')) || 10));
    const candidates = [...dbFiles.values()].filter(
      (f) => !deletedFiles.has(f.id) && f.kind === 'generated' && f.name.endsWith('.sng'),
    );
    const touched = [];
    const step = Math.max(1, Math.floor(candidates.length / count));
    const start = touchedFiles.length % step;
    for (let k = 0; k < count && start + k * step < candidates.length; k++) {
      const f = candidates[start + k * step];
      f.version++;
      f.modifiedDate = isoSeconds(Date.now());
      touched.push(f.name);
    }
    touchedFiles.push(...touched);
    return sendJson(res, 200, { touched });
  }
}
