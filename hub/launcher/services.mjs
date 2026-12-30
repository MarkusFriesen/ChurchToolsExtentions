// Whether the right service answers at an address that somebody has typed: ChurchTools gets the passwords of the login,
// the online ClickTrack the session. It finds typing mistakes, not imitations, and only now: an address where
// nobody answers now is not checked again later.

const TIMEOUT_MS = 5000;

/**
 * 'wrong': another service answers there, or one that sends the browser elsewhere. 'unknown': nobody answers, or not
 * now; the computer may be without internet.
 * @typedef {'ok' | 'wrong' | 'unknown'} Found
 */

/**
 * @param {string} url
 * @param {(answer: Record<string, unknown>) => boolean} isRight
 * @returns {Promise<Found>}
 */
async function find(url, isRight) {
  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' }, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 429 || response.status >= 500) return 'unknown';
    if (!response.ok) return 'wrong';
  } catch {
    return 'unknown';
  }
  try {
    return isRight(await response.json()) ? 'ok' : 'wrong';
  } catch {
    return 'wrong';
  }
}

/** @param {string} address an origin, see addresses.mjs */
export const findChurchTools = (address) => find(`${address}/api/info`,
  ({ version, siteName }) => typeof version === 'string' && typeof siteName === 'string');

/** @param {string} address an origin, see addresses.mjs */
export const findClickTrack = (address) => find(`${address}/api/health`, ({ ok }) => ok === true);
