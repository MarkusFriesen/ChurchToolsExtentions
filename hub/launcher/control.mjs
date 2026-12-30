// The launcher's port on this computer. A second start of the program finds the running one here, and the installer
// ends it; both know the token of running.json. There is a page only while the hub cannot run and so has none itself.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import { contentSecurityPolicy, fallbackPage, stoppedPage } from './fallback.mjs';
import { textsFor } from './texts.mjs';

/** @param {unknown} given @param {string} token */
function isToken(given, token) {
  return typeof given === 'string' && given.length === token.length
    && timingSafeEqual(Buffer.from(given), Buffer.from(token));
}

/**
 * @param {{ hub: import('./hub.mjs').Hub, port: number, token: string, quit: () => void }} options
 */
export function createControl({ hub, port, token, quit }) {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  const own = `http://${hosts[0]}/`;

  /** @param {http.IncomingMessage} request @param {http.ServerResponse} response */
  function answer(request, response) {
    /** @param {number} status @param {Record<string, string>} [headers] @param {string} [body] */
    const send = (status, headers = {}, body = '') => {
      response.writeHead(status, {
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', ...headers,
      });
      response.end(body);
    };
    const nonce = randomBytes(16).toString('base64');
    /** @param {string} body */
    const page = (body) => send(200, {
      'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': contentSecurityPolicy(nonce),
    }, body);
    /** @param {object} body */
    const json = (body) => send(200, { 'Content-Type': 'application/json' }, JSON.stringify(body));

    // a website whose name was pointed at this computer has another Host
    if (!hosts.includes(request.headers.host ?? '')) return send(403);
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const t = textsFor(request.headers['accept-language'] ?? '');

    if (request.headers['x-songs-hub-token'] !== undefined) {
      if (!isToken(request.headers['x-songs-hub-token'], token)) return send(403);
      if (request.method === 'GET' && pathname === '/ping') {
        // where the person can go now; null while the hub starts, which then opens its page itself
        const trouble = hub.inTrouble ? own : null;
        return json({ url: hub.isUp ? hub.url : trouble });
      }
      if (request.method === 'POST' && pathname === '/stop') {
        response.once('close', quit);
        return send(204);
      }
      return send(404);
    }

    // the page asks this until the hub runs, also once it does
    if (request.method === 'GET' && pathname === '/state') return json({ up: hub.isUp, problem: hub.problem(t) });
    if (!hub.inTrouble) return send(404);
    if (request.method === 'GET' && pathname === '/') return page(fallbackPage(t, nonce, hub.problem(t), hub.url));
    // no other website may turn off the hub
    if (request.method !== 'POST' || !hosts.some((h) => request.headers.origin === `http://${h}`)) return send(403);
    if (pathname === '/retry') {
      hub.servers.get('hub')?.tryNow();
      return send(303, { Location: '/' });
    }
    if (pathname === '/stop') {
      response.once('close', quit);
      return page(stoppedPage(t, nonce));
    }
    return send(404);
  }

  return http.createServer((request, response) => {
    try {
      answer(request, response);
    } catch {
      if (!response.headersSent) response.writeHead(400);
      response.end();
    }
  });
}
