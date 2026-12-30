// Where things are: the program next to this file, everything that changes in the data folder of the person.
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PRODUCT = 'Songs Hub';

/**
 * The data folder: SONGS_HUB_DATA_DIR, or the usual place of the system. An update or uninstall never touches it.
 * @param {Record<string, string | undefined>} env
 * @param {string} platform
 * @param {string} home
 */
export function dataFolder(env = process.env, platform = process.platform, home = os.homedir()) {
  const own = env.SONGS_HUB_DATA_DIR?.trim();
  if (own) return path.resolve(own);
  if (platform === 'win32') return path.join(env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), PRODUCT);
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', PRODUCT);
  return path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'songs-hub');
}

/** @param {string} root the data folder */
export function dataPaths(root) {
  return {
    root,
    config: path.join(root, 'config.json'),
    secrets: path.join(root, 'secrets.json'),
    running: path.join(root, 'running.json'),
    logs: path.join(root, 'logs'),
    /** prepared events, written by the online EventSong and read by the hub */
    events: path.join(root, 'eventsong', 'events'),
    songs: path.join(root, 'eventsong', 'songs'),
    clickTrack: path.join(root, 'clicktrack'),
  };
}

/** The installed apps; `hub/build/assemble.mjs` puts them next to the launcher's folder. */
export const appFolders = {
  eventSong: fileURLToPath(new URL('../eventsong', import.meta.url)),
  clickTrack: fileURLToPath(new URL('../clicktrack', import.meta.url)),
};
