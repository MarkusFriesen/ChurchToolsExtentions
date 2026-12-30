import { getBrandingConfig, hasChurchTools, isHubMode, type BrandingConfig } from './config';
import { isHubComputer } from './hub/access';
import { readLimited } from './readLimited';

export interface ChurchBranding {
  churchName: string;
  churchShortName: string;
}

export interface ChurchLogo {
  bytes: Uint8Array;
  contentType: string;
}

const SUCCESS_TTL_MS = 60 * 60 * 1000;
const FAILURE_TTL_MS = 60 * 1000;
const INFO_TIMEOUT_MS = 5_000;
const LOGO_TIMEOUT_MS = 10_000;
/** The hub is mostly without internet: its pages do not wait long for a name and a logo. */
const HUB_TIMEOUT_MS = 1_500;
const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const waitAtMost = (ms: number) => AbortSignal.timeout(isHubMode() ? HUB_TIMEOUT_MS : ms);

const NEUTRAL: ChurchBranding = { churchName: 'ChurchTools', churchShortName: '' };

interface CacheEntry<T> {
  key: string;
  value: T;
  expires: number;
}

let brandingCache: CacheEntry<ChurchBranding> | undefined;
let logoCache: CacheEntry<ChurchLogo | null> | undefined;
const warned = new Set<string>();

/** Logs each distinct message only once per process (never includes secrets). */
function warnOnce(message: string): void {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(`[branding] ${message}`);
}

async function readConfig(): Promise<BrandingConfig | null> {
  // the hub's devices get CHURCH_NAME or the neutral name, and no logo
  if (isHubMode() && !(hasChurchTools() && (await isHubComputer()))) return null;
  try {
    return getBrandingConfig();
  } catch (err) {
    warnOnce(`Branding configuration invalid: ${err instanceof Error ? err.message : 'unknown error'}`);
    return null;
  }
}

function cacheKey(config: BrandingConfig | null): string {
  return JSON.stringify([config?.churchToolsUrl, config?.churchName, config?.logoUrl, process.env.CHURCH_NAME]);
}

async function fetchChurchToolsInfo(baseUrl: string): Promise<ChurchBranding | null> {
  try {
    const res = await fetch(`${baseUrl}/api/info`, {
      headers: { Accept: 'application/json' },
      redirect: 'error',
      cache: 'no-store',
      signal: waitAtMost(INFO_TIMEOUT_MS),
    });
    if (!res.ok) {
      warnOnce(`ChurchTools /api/info answered with HTTP ${res.status}; using neutral church name.`);
      return null;
    }
    const json: unknown = await res.json();
    const obj = json && typeof json === 'object' ? (json as Record<string, unknown>) : {};
    const siteName = typeof obj.siteName === 'string' ? obj.siteName.trim() : '';
    const shortName = typeof obj.shortName === 'string' ? obj.shortName.trim() : '';
    if (!siteName && !shortName) {
      warnOnce('ChurchTools /api/info returned no siteName/shortName; using neutral church name.');
      return null;
    }
    return { churchName: siteName || shortName, churchShortName: shortName || siteName };
  } catch (err) {
    warnOnce(`ChurchTools /api/info not reachable (${err instanceof Error ? err.name : 'error'}); using neutral church name.`);
    return null;
  }
}

/** Church name for the login screen: CHURCH_NAME, else ChurchTools /api/info, else a neutral default. Never throws. */
export async function getBranding(): Promise<ChurchBranding> {
  const config = await readConfig();
  const key = cacheKey(config);
  const now = Date.now();
  if (brandingCache && brandingCache.key === key && brandingCache.expires > now) return brandingCache.value;

  const override = config?.churchName ?? process.env.CHURCH_NAME?.trim();
  let value: ChurchBranding;
  let ttl = SUCCESS_TTL_MS;
  if (override) {
    value = { churchName: override, churchShortName: override };
  } else if (config) {
    const info = await fetchChurchToolsInfo(config.churchToolsUrl);
    value = info ?? NEUTRAL;
    if (!info) ttl = FAILURE_TTL_MS;
  } else {
    value = NEUTRAL;
    ttl = FAILURE_TTL_MS;
  }
  brandingCache = { key, value, expires: now + ttl };
  return value;
}

async function downloadLogo(startUrl: string, allowedOrigin: string | null): Promise<ChurchLogo | null> {
  const signal = waitAtMost(LOGO_TIMEOUT_MS);
  let current = new URL(startUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (current.protocol !== 'http:' && current.protocol !== 'https:') {
      warnOnce('Logo redirect to a non-http(s) URL was refused.');
      return null;
    }
    if (allowedOrigin && current.origin !== allowedOrigin) {
      warnOnce('Logo redirect leaves the ChurchTools origin and was refused.');
      return null;
    }
    const res = await fetch(current, {
      headers: { Accept: 'image/*' },
      redirect: 'manual',
      cache: 'no-store',
      signal,
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      await res.body?.cancel().catch(() => undefined);
      if (!location) return null;
      current = new URL(location, current);
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      warnOnce(`Logo request answered with HTTP ${res.status}.`);
      return null;
    }
    const contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('image/')) {
      await res.body?.cancel().catch(() => undefined);
      warnOnce(`Logo response has unsupported content type "${contentType || 'none'}".`);
      return null;
    }
    const bytes = await readLimited(res, LOGO_MAX_BYTES);
    if (!bytes || bytes.byteLength === 0) {
      warnOnce('Logo response was empty or larger than 2 MB.');
      return null;
    }
    return { bytes, contentType };
  }
  warnOnce(`Logo request exceeded ${MAX_REDIRECTS} redirects.`);
  return null;
}

/** Logo image: CHURCH_LOGO_URL, else ChurchTools /logo. Returns null if none is available. Never throws. */
export async function getLogo(): Promise<ChurchLogo | null> {
  const config = await readConfig();
  const key = cacheKey(config);
  const now = Date.now();
  if (logoCache && logoCache.key === key && logoCache.expires > now) return logoCache.value;

  let value: ChurchLogo | null = null;
  if (config) {
    try {
      value = config.logoUrl
        ? await downloadLogo(config.logoUrl, null)
        : await downloadLogo(`${config.churchToolsUrl}/logo`, config.churchToolsOrigin);
    } catch (err) {
      warnOnce(`Logo could not be loaded (${err instanceof Error ? err.name : 'error'}).`);
    }
  }
  logoCache = { key, value, expires: now + (value ? SUCCESS_TTL_MS : FAILURE_TTL_MS) };
  return value;
}
