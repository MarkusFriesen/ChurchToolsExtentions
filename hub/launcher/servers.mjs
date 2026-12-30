// The three servers of the hub computer and the environment each of them gets.
import path from 'node:path';

/**
 * @typedef {import('./config.mjs').HubConfig} HubConfig
 * @typedef {import('./config.mjs').HubSecrets} HubSecrets
 * @typedef {ReturnType<typeof import('./paths.mjs').dataPaths>} DataPaths
 * @typedef {'hub' | 'clickTrack' | 'online'} ServerId
 * @typedef {{ id: ServerId, folder: string, host: string, port: number, env: Record<string, string> }} ServerPlan
 */

/** Settings of the two apps, and what would change how Node or Next.js run: only the launcher sets these. */
const OWN_NAMES = new RegExp('^(HUB_.*|CHURCHTOOLS_.*|CHURCH_.*|EVENTSONG_.*|CLICKTRACK_.*|SESSION_.*|COOKIE_SECURE'
  + '|DATA_DIR|SONGS_DIR|PORT|HOSTNAME|NODE_OPTIONS|NODE_ENV|NODE_CHANNEL_.*|NEXT_.*|__NEXT_.*|KEEP_ALIVE_TIMEOUT)$', 'i');

/** The environment of this computer without anything that would change the servers. @param {NodeJS.ProcessEnv} env */
export function cleanEnvironment(env) {
  /** @type {Record<string, string>} */
  const clean = {};
  for (const [name, value] of Object.entries(env)) {
    if (value !== undefined && !OWN_NAMES.test(name)) clean[name] = value;
  }
  return clean;
}

/**
 * What to start. Without ClickTrack in the installation the hub runs alone, and its page shows ClickTrack as off.
 * @param {{ config: HubConfig, secrets: HubSecrets, data: DataPaths,
 *   folders: { eventSong: string, clickTrack: string },
 *   withClickTrack: boolean, env: NodeJS.ProcessEnv }} options
 * @returns {ServerPlan[]}
 */
export function planServers({ config, secrets, data, folders, withClickTrack, env }) {
  const { ports } = config;
  const base = { ...cleanEnvironment(env), NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' };
  // the hub and the online EventSong share the events and the session secret, as the cookies of localhost are shared
  const eventSong = { SESSION_SECRET: secrets.eventSongSession, HUB_DATA_DIR: data.events, SONGS_DIR: data.songs };
  /** @param {ServerId} id @param {string} folder @param {string} host @param {Record<string, string>} own */
  const plan = (id, folder, host, own) => {
    const port = ports[id];
    return { id, folder, host, port, env: { ...base, PORT: String(port), HOSTNAME: host, ...own } };
  };

  const plans = [
    plan('hub', folders.eventSong, '0.0.0.0', {
      ...eventSong,
      HUB_MODE: 'offline',
      ...(config.freeShowPort !== null && { HUB_FREESHOW_URL: `http://localhost:${config.freeShowPort}` }),
      ...(config.clickTrackOnline && { HUB_CUE_ORIGINS: config.clickTrackOnline }),
      ...(withClickTrack && {
        HUB_CLICKTRACK_URL: `http://localhost:${ports.clickTrack}`,
        CLICKTRACK_CUE_SECRET: secrets.cue,
      }),
    }),
  ];
  if (withClickTrack) {
    plans.push(plan('clickTrack', folders.clickTrack, '0.0.0.0', {
      HUB_MODE: 'offline',
      SESSION_SECRET: secrets.clickTrackSession,
      DATA_DIR: data.clickTrack,
      HUB_DATA_DIR: path.join(data.clickTrack, 'hub'),
      EVENTSONG_URL: `http://localhost:${ports.hub}`,
      EVENTSONG_CUE_SECRET: secrets.cue,
      ...(config.clickTrackOnline && { HUB_HANDOVER_ORIGINS: config.clickTrackOnline }),
    }));
  }
  // signs in to ChurchTools and downloads services: for this computer only
  plans.push(plan('online', folders.eventSong, '127.0.0.1', {
    ...eventSong,
    CHURCHTOOLS_URL: config.churchTools,
    COOKIE_SECURE: 'false',
  }));
  return plans;
}
