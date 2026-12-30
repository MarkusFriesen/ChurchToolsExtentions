// The two addresses the person at the hub computer gives once.

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** @typedef {'missing' | 'invalid' | 'notHttps' | 'notPlain'} AddressProblem */
/** @typedef {{ address: string } | { problem: AddressProblem }} AddressResult */

/**
 * Reads the address of a server as somebody types it: "https://" may be missing, a slash at the end does not matter.
 * Only https, and http for this computer itself (a test server). No user name, path, query or fragment.
 * @param {unknown} input
 * @returns {AddressResult}
 */
export function readAddress(input) {
  const raw = typeof input === 'string' ? input.trim() : '';
  if (!raw) return { problem: 'missing' };
  if (raw.length > 300 || /\s/.test(raw)) return { problem: 'invalid' };
  const text = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  if (!URL.canParse(text)) return { problem: 'invalid' };
  const url = new URL(text);
  const loopback = LOOPBACK_HOSTS.includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) return { problem: 'notHttps' };
  if (url.username || url.password || url.pathname !== '/' || /[?#]/.test(text)) return { problem: 'notPlain' };
  if (!loopback && !url.hostname.includes('.')) return { problem: 'invalid' };
  return { address: url.origin };
}
