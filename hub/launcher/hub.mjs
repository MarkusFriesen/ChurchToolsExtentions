// All servers of the hub together: start, stop, and how they are.
import { randomInt } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { writeJson } from './config.mjs';
import { LogFile } from './logFile.mjs';
import { planServers } from './servers.mjs';
import { Supervisor } from './supervisor.mjs';

/** @typedef {import('./servers.mjs').ServerId} ServerId */

/** Without the letters and digits that look alike. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const makeCode = () => Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
/** Time for the answer to the page that asked, before the server that sends it is stopped. */
const ANSWER_MS = 300;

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
    /** One pair for each run of the launcher: a server that restarts keeps its code. */
    this.codes = { hub: makeCode(), clickTrack: makeCode() };
    /** @type {Map<ServerId, Supervisor>} */
    this.servers = new Map();
    /** one change after the other */
    this.queue = Promise.resolve();
    /** The hub could not run and has not been up since: the launcher shows its own page. */
    this.inTrouble = false;
    /** @type {() => void} */
    this.onChange = () => undefined;
    /** What the hub asks the launcher; ClickTrack may not. @type {import('./supervisor.mjs').OnMessage | undefined} */
    this.onMessage = undefined;
  }

  plans() {
    return planServers({ ...this, env: process.env });
  }

  /** Starts the servers. Does not wait until they answer. */
  start() {
    for (const folder of [this.data.events, this.data.songs, this.data.clickTrack]) {
      fs.mkdirSync(folder, { recursive: true });
    }
    for (const plan of this.plans()) this.run(plan);
  }

  /** @param {import('./servers.mjs').ServerPlan} plan */
  run(plan) {
    const isHub = plan.id === 'hub';
    const server = new Supervisor(plan, new LogFile(this.data.logs, plan.id), (text) => this.log.line(text), {
      onChange: () => {
        if (isHub && server.failing) this.inTrouble = true;
        if (isHub && server.state === 'running') this.inTrouble = false;
        this.onChange();
      },
      onMessage: isHub ? this.onMessage : undefined,
    });
    this.servers.set(plan.id, server);
    void server.start();
  }

  /** @param {() => Promise<void>} step */
  next(step) {
    this.queue = this.queue.then(step);
    return this.queue;
  }

  stop() {
    return this.next(async () => {
      await Promise.all([...this.servers.values()].map((server) => server.stop()));
      this.servers.clear();
    });
  }

  /** @param {Partial<import('./config.mjs').HubConfig>} changes */
  save(changes) {
    this.config = { ...this.config, ...changes };
    writeJson(this.data.config, this.config);
    this.log.line('settings saved');
  }

  /**
   * Saves new addresses. The servers they concern restart with them, a moment later. Returns whether the hub does.
   * @param {import('./addresses.mjs').HubAddresses} addresses
   */
  change(addresses) {
    this.save(addresses);
    const changed = this.plans().filter((plan) => !isDeepStrictEqual(plan, this.servers.get(plan.id)?.plan));
    void this.next(async () => {
      if (changed.length) await new Promise((resolve) => setTimeout(resolve, ANSWER_MS));
      await Promise.all(changed.map(async (plan) => {
        const old = this.servers.get(plan.id);
        await old?.stop();
        // not after the launcher was told to quit
        if (old && this.servers.get(plan.id) === old) this.run(plan);
      }));
    });
    return changed.some((plan) => plan.id === 'hub');
  }

  get isUp() {
    return this.servers.get('hub')?.state === 'running';
  }

  /** The hub's own page on this computer. */
  get url() {
    return `http://localhost:${this.config.ports.hub}/hub`;
  }

  /** Why the hub has no page now. @param {import('./texts.mjs').Texts} t */
  problem(t) {
    const server = this.servers.get('hub');
    if (server?.state === 'portTaken') return t.portTaken(this.config.ports.hub);
    return server?.failing ? t.notRunning(this.data.logs) : t.starting;
  }

  /** How the servers are, for the settings page. @returns {import('../../src/lib/hubSettings').HubServer[]} */
  states() {
    const { hub, clickTrack } = this.config.ports;
    return [
      { id: 'hub', port: hub, state: this.servers.get('hub')?.state ?? 'stopped' },
      {
        id: 'clickTrack', port: clickTrack,
        state: this.withClickTrack ? this.servers.get('clickTrack')?.state ?? 'stopped' : 'absent',
      },
    ];
  }
}
