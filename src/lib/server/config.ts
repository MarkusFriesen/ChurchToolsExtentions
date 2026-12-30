import path from 'node:path';
import { parseHubLink } from '@/lib/hubLink';

/** Raised when required environment variables are missing or invalid. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export interface AppConfig {
  /** ChurchTools base URL without trailing slash; empty in a hub that has none. */
  churchToolsUrl: string;
  /** Origin (scheme + host + port) of the ChurchTools instance. */
  churchToolsOrigin: string;
  sessionSecret: string;
  cookieSecure: boolean;
  sessionTtlSeconds: number;
  /** Lifetime of a session without "remember me" (browser-session cookie). */
  sessionTtlShortSeconds: number;
}

/** Start of the example value in .env.example. It is public: whoever knows the secret can forge sessions. */
const EXAMPLE_SECRET = 'change-me';

let cached: AppConfig | undefined;

function readChurchToolsUrl(): { url: string; origin: string } {
  const raw = process.env.CHURCHTOOLS_URL?.trim();
  if (!raw) throw new ConfigError('Environment variable CHURCHTOOLS_URL is required (e.g. https://mychurch.church.tools).');
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ConfigError('CHURCHTOOLS_URL is not a valid URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ConfigError('CHURCHTOOLS_URL must start with http:// or https://.');
  }
  const url = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  return { url, origin: parsed.origin };
}

function readSessionTtlSeconds(): number {
  const raw = process.env.SESSION_TTL_DAYS?.trim();
  if (!raw) return 14 * 24 * 3600;
  const days = Number(raw);
  if (!Number.isFinite(days) || days <= 0) throw new ConfigError('SESSION_TTL_DAYS must be a positive number.');
  return Math.round(days * 24 * 3600);
}

function readSessionTtlShortSeconds(): number {
  const raw = process.env.SESSION_TTL_HOURS_SHORT?.trim();
  if (!raw) return 12 * 3600;
  const hours = Number(raw);
  if (!Number.isFinite(hours) || hours <= 0) throw new ConfigError('SESSION_TTL_HOURS_SHORT must be a positive number.');
  return Math.round(hours * 3600);
}

export interface BrandingConfig {
  /** ChurchTools base URL without trailing slash. */
  churchToolsUrl: string;
  churchToolsOrigin: string;
  /** Optional override for the church name (CHURCH_NAME). */
  churchName?: string;
  /** Optional absolute http(s) URL overriding the ChurchTools logo (CHURCH_LOGO_URL). */
  logoUrl?: string;
}

/**
 * Reads only the branding related variables (does not require SESSION_SECRET), lazily on each call.
 * Throws ConfigError if CHURCHTOOLS_URL / CHURCH_LOGO_URL are missing or invalid.
 */
export function getBrandingConfig(): BrandingConfig {
  const { url, origin } = readChurchToolsUrl();
  const churchName = process.env.CHURCH_NAME?.trim() || undefined;
  let logoUrl: string | undefined;
  const rawLogo = process.env.CHURCH_LOGO_URL?.trim();
  if (rawLogo) {
    let parsed: URL;
    try {
      parsed = new URL(rawLogo);
    } catch {
      throw new ConfigError('CHURCH_LOGO_URL is not a valid URL.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new ConfigError('CHURCH_LOGO_URL must be an absolute http:// or https:// URL.');
    }
    logoUrl = parsed.toString();
  }
  return { churchToolsUrl: url, churchToolsOrigin: origin, churchName, logoUrl };
}

/**
 * Absolute path of the server-side song store (SONGS_DIR, default `./data/songs` relative to the
 * working directory). Independent of the other variables, read lazily on each call.
 */
export function getSongsDir(): string {
  const raw = process.env.SONGS_DIR?.trim();
  // runtime data folder, not part of the build: keep it out of the standalone file tracing
  return path.resolve(/*turbopackIgnore: true*/ raw || path.join(process.cwd(), 'data', 'songs'));
}

/**
 * Secret with which ClickTrack's server may send page cues (CLICKTRACK_CUE_SECRET); null: not set, there are none.
 * Independent of the other variables, read on each call.
 */
export function getCueSecret(): string | null {
  const secret = process.env.CLICKTRACK_CUE_SECRET?.trim();
  if (!secret) return null;
  if (secret.length < 32) throw new ConfigError('CLICKTRACK_CUE_SECRET must be at least 32 characters long.');
  return secret;
}

/**
 * The server runs as the offline hub (HUB_MODE=offline): its devices see only the events prepared on its disk. With
 * CHURCHTOOLS_URL the browser on its own computer can also sign in to ChurchTools and prepare them (hub/access.ts).
 * Independent of the other variables, read on each call.
 */
export function isHubMode(): boolean {
  return process.env.HUB_MODE?.trim().toLowerCase() === 'offline';
}

/** Whether this server knows a ChurchTools at all: always, except for a hub without CHURCHTOOLS_URL. */
export const hasChurchTools = (): boolean => !isHubMode() || getConfig().churchToolsUrl !== '';

/** The hub works without ChurchTools: a wrong address must not stop it when the band is waiting (startHub logs it). */
function readHubChurchToolsUrl(): { url: string; origin: string } {
  try {
    return readChurchToolsUrl();
  } catch {
    return { url: '', origin: '' };
  }
}

/** Absolute path of the events prepared for the offline hub (HUB_DATA_DIR, default `./data/hub`). Read on each call. */
export function getHubDataDir(): string {
  const raw = process.env.HUB_DATA_DIR?.trim();
  return path.resolve(/*turbopackIgnore: true*/ raw || path.join(process.cwd(), 'data', 'hub'));
}

/** Fixed code for joining the hub (HUB_PAIRING_CODE), in capital letters; null: not set, each start makes a new one. */
export function getHubPairingCode(): string | null {
  const code = process.env.HUB_PAIRING_CODE?.replace(/[\s-]/g, '').toUpperCase();
  if (!code) return null;
  if (!/^[A-Z0-9]{6,32}$/.test(code)) throw new ConfigError('HUB_PAIRING_CODE must be 6 to 32 letters and digits.');
  return code;
}

/**
 * Origins of the ClickTrack pages that may send cues to the hub from its own computer without a secret
 * (HUB_CUE_ORIGINS, separated by commas); empty: none. Read on each call.
 */
export function getHubCueOrigins(): string[] {
  const entries = (process.env.HUB_CUE_ORIGINS ?? '').split(',').map((entry) => entry.trim()).filter(Boolean);
  return entries.map((entry) => {
    const url = URL.canParse(entry) ? new URL(entry) : null;
    if (!url || !/^https?:$/.test(url.protocol) || url.pathname !== '/' || url.search || url.hash) {
      throw new ConfigError('HUB_CUE_ORIGINS must list origins like https://click.example.org, separated by commas.');
    }
    return url.origin;
  });
}

/**
 * Address of the offline hub at church, which the normal app shows its devices as a link and QR code (HUB_LINK_URL,
 * e.g. http://192.168.1.20:3000); null: not set or not an http(s) address, there is no entry. The hub itself has none.
 * Read on each call.
 */
export function getHubLinkUrl(): string | null {
  return isHubMode() ? null : parseHubLink(process.env.HUB_LINK_URL);
}

/** This computer only, with a port, and nothing else: no path, no user name. */
const LOOPBACK_URL = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):(\d{1,5})\/?$/i;

function loopbackUrl(raw: string | undefined): string | null {
  const match = LOOPBACK_URL.exec(raw?.trim() ?? '');
  const port = Number(match?.[2]);
  return match && port >= 1 && port <= 65535 ? `http://${match[1].toLowerCase()}:${port}` : null;
}

/**
 * Address of FreeShow's API, which shows the slides of the songs (HUB_FREESHOW_URL); null: off. Only in hub mode, and
 * only on the hub computer itself: any other address counts as not set (startHub says so). Read on each call.
 */
export function getFreeShowUrl(): string | null {
  return isHubMode() ? loopbackUrl(process.env.HUB_FREESHOW_URL) : null;
}

/**
 * Address of ClickTrack in hub mode on the hub computer (HUB_CLICKTRACK_URL, e.g. http://localhost:3001), which the
 * phone of the Music Director opens to play the click; null: off. Only in hub mode and only on this computer, as for
 * FreeShow.
 */
export function getHubClickTrackUrl(): string | null {
  return isHubMode() ? loopbackUrl(process.env.HUB_CLICKTRACK_URL) : null;
}

/**
 * Origin of the church's online ClickTrack, from which "Download for offline" fetches the click tracks of an event
 * (CLICKTRACK_ONLINE_URL, e.g. https://click.example.org); null: off. It is sent the person's ChurchTools session, so
 * only https, or http on this computer for tests; anything else counts as not set (startHub says so). Only in hub mode.
 */
export function getClickTrackOnlineUrl(): string | null {
  const raw = process.env.CLICKTRACK_ONLINE_URL?.trim();
  if (!raw || !isHubMode()) return null;
  const url = URL.canParse(raw) ? new URL(raw) : null;
  if (!url || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
  return url.protocol === 'https:' ? url.origin : loopbackUrl(url.origin);
}

/** So long before the first click of a section its slide appears (HUB_FREESHOW_LEAD_MS, 0 to 3000, default 1000). */
export function getFreeShowLeadMs(): number {
  const raw = process.env.HUB_FREESHOW_LEAD_MS?.trim();
  const ms = raw ? Number(raw) : NaN;
  return Number.isNaN(ms) ? 1000 : Math.round(Math.min(3000, Math.max(0, ms)));
}

/** Reads and validates the environment on first use (never at import/build time). */
export function getConfig(): AppConfig {
  if (cached) return cached;

  const hub = isHubMode();
  const { url, origin } = hub ? readHubChurchToolsUrl() : readChurchToolsUrl();
  const sessionSecret = process.env.SESSION_SECRET ?? '';
  if (sessionSecret.length < 32) throw new ConfigError('Environment variable SESSION_SECRET is required and must be at least 32 characters long.');

  if (sessionSecret.startsWith(EXAMPLE_SECRET)) {
    throw new ConfigError('SESSION_SECRET is still the example value. Generate your own, see .env.example.');
  }

  cached = {
    churchToolsUrl: url,
    churchToolsOrigin: origin,
    sessionSecret,
    // the hub is reached over plain http
    cookieSecure: !hub && process.env.COOKIE_SECURE?.trim().toLowerCase() !== 'false',
    sessionTtlSeconds: readSessionTtlSeconds(),
    sessionTtlShortSeconds: readSessionTtlShortSeconds(),
  };
  return cached;
}
