// The launcher's page on this computer: set-up, states, Quit. Loopback only, and only for its own pages: another
// website in the same browser must not be able to stop the hub or change its addresses.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import { readAddress } from './addresses.mjs';
import { findChurchTools } from './churchTools.mjs';
import { isComplete } from './config.mjs';
import { contentSecurityPolicy, rowsHtml, settingsPage, statusPage, stoppedPage } from './page.mjs';
import { textsFor } from './texts.mjs';

const MAX_BODY = 4096;

/** @param {http.IncomingMessage} request */
async function readForm(request) {
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (text.length > MAX_BODY) throw new Error('too large');
  }
  return new URLSearchParams(text);
}

/** @param {unknown} given @param {string} token */
function isToken(given, token) {
  return typeof given === 'string' && given.length === token.length
    && timingSafeEqual(Buffer.from(given), Buffer.from(token));
}

/** The form as saved, or what is wrong with it. ClickTrack may be empty. @param {URLSearchParams} form */
export function readSettings(form) {
  const values = { churchTools: form.get('churchTools') ?? '', clickTrackOnline: form.get('clickTrackOnline') ?? '' };
  const churchTools = readAddress(values.churchTools);
  const clickTrack = values.clickTrackOnline.trim() ? readAddress(values.clickTrackOnline) : { address: '' };
  /** @type {import('./page.mjs').Problems} */
  const problems = {};
  if ('problem' in churchTools) problems.churchTools = churchTools.problem;
  if ('problem' in clickTrack) problems.clickTrackOnline = clickTrack.problem;
  if ('problem' in churchTools || 'problem' in clickTrack) return { values, problems };
  return { values, addresses: { churchTools: churchTools.address, clickTrackOnline: clickTrack.address } };
}

/**
 * @param {{ hub: import('./hub.mjs').Hub, port: number, token: string, quit: () => void }} options
 * `token` is known to a second start of the launcher, from running.json
 */
export function createControl({ hub, port, token, quit }) {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];

  /** @param {http.IncomingMessage} request @param {http.ServerResponse} response */
  async function answer(request, response) {
    /** @param {number} status @param {Record<string, string>} [headers] @param {string} [body] */
    const send = (status, headers = {}, body = '') => {
      response.writeHead(status, {
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', ...headers,
      });
      response.end(body);
    };
    const nonce = randomBytes(16).toString('base64');
    /** @param {string} body @param {number} [status] */
    const page = (body, status = 200) => send(status, {
      'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': contentSecurityPolicy(nonce),
    }, body);

    // a website whose name was pointed at this computer has another Host
    if (!hosts.includes(request.headers.host ?? '')) return send(403);
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const byLauncher = isToken(request.headers['x-songs-hub-token'], token);
    if (request.method === 'POST' && !byLauncher && !hosts.some((h) => request.headers.origin === `http://${h}`)) {
      return send(403);
    }
    const t = textsFor(request.headers['accept-language'] ?? '');

    switch (`${request.method} ${pathname}`) {
      case 'GET /':
        if (!isComplete(hub.config)) return send(303, { Location: '/settings' });
        return page(statusPage(t, nonce, hub.rows(t)));
      case 'GET /servers':
        return send(200, { 'Content-Type': 'text/html; charset=utf-8' }, rowsHtml(t, hub.rows(t)));
      case 'GET /settings':
        return page(settingsPage(t, nonce, hub.config, {}, isComplete(hub.config)));
      case 'POST /settings': {
        const { values, addresses, problems } = readSettings(await readForm(request));
        if (!addresses) return page(settingsPage(t, nonce, values, problems, isComplete(hub.config)), 400);
        if (await findChurchTools(addresses.churchTools) === 'wrong') {
          return page(settingsPage(t, nonce, values, { churchTools: 'notChurchTools' }, isComplete(hub.config)), 400);
        }
        await hub.change(addresses);
        return send(303, { Location: '/' });
      }
      case 'POST /stop':
        response.once('close', quit);
        return page(stoppedPage(t, nonce));
      case 'GET /ping':
        return send(byLauncher ? 204 : 403);
      default:
        return send(404);
    }
  }

  return http.createServer((request, response) => {
    answer(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(400);
      response.end();
    });
  });
}
