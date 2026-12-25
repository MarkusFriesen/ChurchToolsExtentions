// The code with which a device joins the hub: whoever stands in the room can read it from the computer.

import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { getHubPairingCode } from '../config';

/** Without the letters and digits that look alike. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 6;

const store = globalThis as typeof globalThis & { __hubPairingCode?: string };

/** The code of this run: HUB_PAIRING_CODE, else a random one. */
export function pairingCode(): string {
  return (store.__hubPairingCode ??=
    getHubPairingCode() ?? Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''));
}

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Capital letters, spaces and hyphens do not matter. How long the check takes tells nothing about the code. */
export function isPairingCode(sent: string): boolean {
  return timingSafeEqual(digest(sent.replace(/[\s-]/g, '').toUpperCase()), digest(pairingCode()));
}
