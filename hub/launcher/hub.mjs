// All servers of the hub together: start, stop, and how they are.
import fs from 'node:fs';
import path from 'node:path';
import { isComplete, writeJson } from './config.mjs';
import { LogFile } from './logFile.mjs';
import { planServers } from './servers.mjs';
import { Supervisor } from './supervisor.mjs';

/** @typedef {import('./servers.mjs').ServerId} ServerId */
/** @type {ServerId[]} */
const ORDER = ['hub', 'clickTrack', 'online'];
/** @type {Record<import('./supervisor.mjs').ServerState, import('./page.mjs').Row['tone']>} */
const TONES = { starting: 'wait', running: 'ok', portTaken: 'problem', ended: 'problem', stopped: 'off' };

export class Hub {
  /**
   * @param {{ config: import('./config.mjs').HubConfig, secrets: import('./config.mjs').HubSecrets,
   *   data: import('./servers.mjs').DataPaths, folders: { eventSong: string, clickTrack: string },
   *   log: LogFile }} options
   */
  constructor({ config, secrets, data, folders, log }) {
    this.config = config;
    this.secrets = secrets;
    this.data = data;
    this.folders = folders;
    this.log = log;
    this.withClickTrack = fs.existsSync(path.join(folders.clickTrack, 'server.js'));
    /** @type {Map<ServerId, Supervisor>} */
    this.servers = new Map();
    /** one change after the other */
    this.queue = Promise.resolve();
  }

  /** Starts the servers, once ChurchTools is known. Does not wait until they answer. */
  start() {
    if (!isComplete(this.config)) return;
    for (const folder of [this.data.events, this.data.songs, this.data.clickTrack]) {
      fs.mkdirSync(folder, { recursive: true });
    }
    const plans = planServers({ ...this, env: process.env });
    for (const plan of plans) {
      const server = new Supervisor(plan, new LogFile(this.data.logs, plan.id), (text) => this.log.line(text));
      this.servers.set(plan.id, server);
      void server.start();
    }
  }

  stop() {
    this.queue = this.queue.then(async () => {
      await Promise.all([...this.servers.values()].map((server) => server.stop()));
      this.servers.clear();
    });
    return this.queue;
  }

  /** Saves new addresses and starts the servers with them. @param {import('./page.mjs').Addresses} addresses */
  async change(addresses) {
    this.config = { ...this.config, ...addresses };
    writeJson(this.data.config, this.config);
    this.log.line('settings saved');
    await this.stop();
    this.start();
  }

  /** @param {ServerId} id */
  url(id) {
    const { ports } = this.config;
    const pages = { hub: '/hub', clickTrack: '/', online: '/live' };
    return `http://localhost:${ports[id]}${pages[id]}`;
  }

  /** What the launcher's page lists. @param {import('./texts.mjs').Texts} t @returns {import('./page.mjs').Row[]} */
  rows(t) {
    /** @type {import('./page.mjs').Row[]} */
    const rows = ORDER.map((id) => {
      const name = t.servers[id];
      if (id === 'clickTrack' && !this.withClickTrack) return { name, state: t.states.absent, tone: 'off' };
      const state = this.servers.get(id)?.state ?? 'stopped';
      return {
        name,
        state: state === 'portTaken' ? t.portTaken(this.config.ports[id]) : t.states[state],
        tone: TONES[state],
        // the drummer's phone opens ClickTrack, not this computer
        url: state === 'running' && id !== 'clickTrack' ? this.url(id) : undefined,
      };
    });
    if (this.config.clickTrackOnline) {
      rows.push({ name: t.servers.handover, state: '', tone: 'off', url: this.config.clickTrackOnline });
    }
    return rows;
  }
}
