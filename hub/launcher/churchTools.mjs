// Whether ChurchTools answers at an address, before people type their password into the login for it.

const TIMEOUT_MS = 5000;

/**
 * 'wrong': another service answers there, or one that sends the browser elsewhere. 'unknown': nobody answers, or not
 * now; the computer may be without internet.
 * @param {string} address an origin, see addresses.mjs
 * @returns {Promise<'ok' | 'wrong' | 'unknown'>}
 */
export async function findChurchTools(address) {
  let response;
  try {
    response = await fetch(`${address}/api/info`, {
      headers: { Accept: 'application/json' }, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 429 || response.status >= 500) return 'unknown';
    if (!response.ok) return 'wrong';
  } catch {
    return 'unknown';
  }
  try {
    const { version, siteName } = /** @type {Record<string, unknown>} */ (await response.json());
    return typeof version === 'string' && typeof siteName === 'string' ? 'ok' : 'wrong';
  } catch {
    return 'wrong';
  }
}
