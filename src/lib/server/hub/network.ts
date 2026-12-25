import { networkInterfaces } from 'node:os';

export interface LanAddress { address: string; adapter: string }

/** Networks inside this computer (virtual machines, containers): no other device reaches it there. */
const VIRTUAL = /vethernet|virtual|vmware|vbox|docker|wsl|bridge|utun|tailscale/i;
const rank = ({ address, adapter }: LanAddress): number =>
  (VIRTUAL.test(adapter) ? 2 : 0) + (address.startsWith('169.254.') ? 1 : 0);

/** The IPv4 addresses under which other devices may reach this computer, the likely ones first. */
export function lanAddresses(): LanAddress[] {
  return Object.entries(networkInterfaces())
    .flatMap(([adapter, list]) =>
      (list ?? []).filter((a) => a.family === 'IPv4' && !a.internal).map(({ address }) => ({ address, adapter })))
    .sort((a, b) => rank(a) - rank(b));
}

export const joinUrl = (address: string, port: string, code: string): string =>
  `http://${address}:${port}/hub/join?code=${encodeURIComponent(code)}`;
