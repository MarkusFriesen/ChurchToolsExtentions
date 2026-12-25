// Who sent a request, in hub mode: the address of the connection itself. X-Forwarded-For does not tell, as the hub has
// no reverse proxy in front of it and Next.js passes on whatever the client wrote there.
//
// Route handlers cannot see the connection, so its address goes into a request header before Next.js gets the request.
// The header starts with a random token that only this process knows: one sent by a client is worth nothing.

import { subscribe } from 'node:diagnostics_channel';
import { randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

/** next.config.ts names it too: requests that have it get no Strict-Transport-Security. */
const PEER_HEADER = 'x-hub-peer';
/** Set by the experimental server of Next.js, behind which every connection seems to come from this computer. */
const SWITCHYARD_HEADER = 'x-nextjs-switchyard-connection';

// on globalThis: the start code and the routes are separate bundles with their own copy of this module
const store = globalThis as typeof globalThis & { __hubPeerToken?: string };

/** Starts noting the address of every request. Called once, before the server takes requests. */
export function watchPeers(): void {
  if (store.__hubPeerToken) return;
  const token = randomBytes(24).toString('base64url');
  store.__hubPeerToken = token;
  subscribe('http.server.request.start', (message) => {
    const { request } = message as { request: IncomingMessage };
    const address = request.headers[SWITCHYARD_HEADER] === undefined ? request.socket.remoteAddress : undefined;
    request.headers[PEER_HEADER] = `${token} ${address ?? 'unknown'}`;
  });
}

/** The address a request came from; 'unknown' if it cannot be told for sure. */
export function peerAddress(headers: Headers): string {
  const [token, address] = (headers.get(PEER_HEADER) ?? '').split(' ');
  return store.__hubPeerToken && token === store.__hubPeerToken && address ? address : 'unknown';
}

const LOOPBACK_ADDRESS = /^(::1|(::ffff:)?127\.\d+\.\d+\.\d+)$/i;
const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/**
 * The request comes from a browser on the hub computer itself. The name in the address bar must be the computer's own,
 * too: otherwise any web site could point its name at 127.0.0.1 and read what the hub shows only here.
 */
export function isLoopback(headers: Headers): boolean {
  return LOOPBACK_ADDRESS.test(peerAddress(headers)) && LOOPBACK_HOST.test(headers.get('host') ?? '');
}
