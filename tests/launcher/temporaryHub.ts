import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { loadConfig, loadSecrets } from '../../hub/launcher/config.mjs';
import { Hub } from '../../hub/launcher/hub.mjs';
import { LogFile } from '../../hub/launcher/logFile.mjs';
import { dataPaths } from '../../hub/launcher/paths.mjs';

/** The hub of an empty data folder, not started; its folder has no ClickTrack. */
export function temporaryHub() {
  const data = dataPaths(fs.mkdtempSync(path.join(os.tmpdir(), 'songs hub ')));
  const folders = { eventSong: path.join(data.root, 'app'), clickTrack: path.join(data.root, 'none') };
  fs.mkdirSync(folders.eventSong);
  return new Hub({
    config: loadConfig(data.config), secrets: loadSecrets(data.secrets), data, folders, log: new LogFile(data.logs, 'launcher'),
  });
}

/** A server on a free port of this computer. */
export async function listen(server: http.Server): Promise<number> {
  server.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  return (server.address() as AddressInfo).port;
}

export async function freePort(): Promise<number> {
  const server = http.createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
}

export async function until(isTrue: () => boolean, ms = 10_000): Promise<void> {
  for (const end = Date.now() + ms; !isTrue();) {
    if (Date.now() > end) throw new Error('It did not happen in time');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
