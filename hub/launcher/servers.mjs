// The servers of the hub computer and the environment each of them gets.
import path from 'node:path';

/**
 * @typedef {import('./config.mjs').HubConfig} HubConfig
 * @typedef {import('./config.mjs').HubSecrets} HubSecrets
 * @typedef {ReturnType<typeof import('./paths.mjs').dataPaths>} DataPaths
 * @typedef {'hub' | 'clickTrack'} ServerId
 * @typedef {{ id: ServerId, folder: string, host: string, port: number, env: Record<string, string> }} ServerPlan
 */

/** Settings of the two apps, and what would change how Node or Next.js run: only the launcher sets these. */
const OWN_NAMES = new RegExp('^(HUB_.*|CHURCHTOOLS_.*|CHURCH_.*|EVENTSONG_.*|CLICKTRACK_.*|SESSION_.*|COOKIE_SECURE'
  + '|DATA_DIR|SONGS_DIR|PORT|HOSTNAME|NODE_OPTIONS|NODE_ENV|NODE_CHANNEL_.*|NODE_TLS_REJECT_UNAUTHORIZED|NEXT_.*'
  + '|__NEXT_.*|KEEP_ALIVE_TIMEOUT)$', 'i');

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
 * A computer behind a proxy may need it for ChurchTools, but the servers reach each other without it. In a list "*" has
 * no meaning, only alone.
 * @param {Record<string, string>} env
 */
function withoutProxyHere(env) {
  const others = Object.entries(env).filter(([name]) => name.toUpperCase() !== 'NO_PROXY');
  const given = env.no_proxy || env.NO_PROXY;
  const list = given?.trim() === '*' ? '*' : [given, 'localhost', '127.0.0.1'].filter(Boolean).join(',');
  return { ...Object.fromEntries(others), NO_PROXY: list };
}

/**
 * What to start. Without ClickTrack in the installation the hub runs alone, and its page shows ClickTrack as off.
 * `codes`: the pairing codes; the servers have none of their own, as they would be new after each restart.
 * @param {{ config: HubConfig, secrets: HubSecrets, data: DataPaths, codes: Record<ServerId, string>,
 *   folders: { eventSong: string, clickTrack: string },
 *   withClickTrack: boolean, env: NodeJS.ProcessEnv }} options
 * @returns {ServerPlan[]}
 */
export function planServers({ config, secrets, data, codes, folders, withClickTrack, env }) {
  const { ports } = config;
  const base = { ...withoutProxyHere(cleanEnvironment(env)), NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' };
  /** @param {ServerId} id @param {string} folder @param {string} host @param {Record<string, string>} own */
  const plan = (id, folder, host, own) => {
    const port = ports[id];
    const common = { PORT: String(port), HOSTNAME: host, HUB_MODE: 'offline', HUB_PAIRING_CODE: codes[id] };
    return { id, folder, host, port, env: { ...base, ...common, ...own } };
  };

  const plans = [
    plan('hub', folders.eventSong, '0.0.0.0', {
      // it may ask the launcher, see answers.mjs
      HUB_LAUNCHER: '1',
      SESSION_SECRET: secrets.eventSongSession,
      HUB_DATA_DIR: data.events,
      SONGS_DIR: data.songs,
      // only the browser on this computer can sign in there (EventSong: hub/access.ts)
      ...(config.churchTools && { CHURCHTOOLS_URL: config.churchTools }),
      ...(config.freeShowPort !== null && { HUB_FREESHOW_URL: `http://localhost:${config.freeShowPort}` }),
      ...(config.clickTrackOnline && { HUB_CUE_ORIGINS: config.clickTrackOnline }),
      ...(withClickTrack && {
        HUB_CLICKTRACK_URL: `http://localhost:${ports.clickTrack}`,
        CLICKTRACK_CUE_SECRET: secrets.cue,
        // "Download for offline" fetches the click tracks there
        ...(config.clickTrackOnline && { CLICKTRACK_ONLINE_URL: config.clickTrackOnline }),
      }),
    }),
  ];
  if (withClickTrack) {
    plans.push(plan('clickTrack', folders.clickTrack, '0.0.0.0', {
      SESSION_SECRET: secrets.clickTrackSession,
      DATA_DIR: data.clickTrack,
      HUB_DATA_DIR: path.join(data.clickTrack, 'hub'),
      EVENTSONG_URL: `http://localhost:${ports.hub}`,
      EVENTSONG_CUE_SECRET: secrets.cue,
      ...(config.clickTrackOnline && { HUB_HANDOVER_ORIGINS: config.clickTrackOnline }),
    }));
  }
  return plans;
}
