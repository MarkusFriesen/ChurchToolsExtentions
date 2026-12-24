// Date helpers (all UTC), and the days the mock has data for.

export const DAY = 86400000;

export const pad = (n, l = 2) => String(n).padStart(l, '0');
export const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const dmy = (d) => `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
export const startOfUtcDay = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
export const mod = (a, n) => ((a % n) + n) % n;

function nextSundayOnOrAfter(date) {
  const d = startOfUtcDay(date);
  return new Date(d.getTime() + mod(7 - d.getUTCDay(), 7) * DAY);
}

const NOW = new Date();
export const RANGE_START = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() - 2, 1));
export const RANGE_END = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() + 4, 0)); // last day of month +3
export const NEXT_SUNDAY = nextSundayOnOrAfter(NOW);
export const BROKEN_SUNDAY = nextSundayOnOrAfter(new Date(startOfUtcDay(NOW).getTime() + 21 * DAY));

export function weekOffset(sunday) {
  return Math.round((sunday.getTime() - NEXT_SUNDAY.getTime()) / (7 * DAY));
}

export const isoSeconds = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
