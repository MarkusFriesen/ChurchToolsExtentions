// Keeps one server running: starts it, waits until it answers, and starts it again when it ends.
import { spawn } from 'node:child_process';
import { isPortTaken } from './ports.mjs';

const GUARD = new URL('./guard.mjs', import.meta.url).href;
const FIRST_RETRY_MS = 1000;
const LONGEST_RETRY_MS = 30_000;
/** a server that ran so long starts again at once */
const STABLE_MS = 60_000;
const STOP_MS = 4000;
/** a server that does not answer for so long after its start is stuck, though a slow computer may still get there */
const STUCK_MS = 45_000;

/** @param {number} attempt 0 for the first one */
export const retryDelay = (attempt) => Math.min(LONGEST_RETRY_MS, FIRST_RETRY_MS * 2 ** attempt);

/** @typedef {import('../../src/lib/hubSettings').HubServerState} ServerState */
/** @typedef {(message: unknown, reply: (answer: object, sent: () => void) => void) => void} OnMessage */

/** So many starts in a row without success, and it is no longer a matter of waiting. */
const FAILED_STARTS = 3;

export class Supervisor {
  /**
   * @param {import('./servers.mjs').ServerPlan} plan
   * @param {import('./logFile.mjs').LogFile} log output of the server
   * @param {(text: string) => void} say a line for the launcher's log
   * @param {{ onChange?: () => void, onMessage?: OnMessage }} on a new state; a message of the server
   */
  constructor(plan, log, say, { onChange = () => undefined, onMessage } = {}) {
    this.plan = plan;
    this.log = log;
    this.say = say;
    this.onChange = onChange;
    this.onMessage = onMessage;
    /** @type {ServerState} */
    this.state = 'starting';
    /** @type {import('node:child_process').ChildProcess | null} */
    this.child = null;
    /** @type {NodeJS.Timeout | undefined} */
    this.timer = undefined;
    this.attempt = 0;
    this.stuck = false;
    this.stopping = false;
    this.checkingPort = false;
  }

  /** @param {ServerState} state */
  enter(state) {
    this.state = state;
    this.onChange();
  }

  /** It cannot run: another program has the port, it keeps ending, or it never answers. */
  get failing() {
    if (this.stuck) return true;
    // a port may still be in use for a moment by the server that has just ended
    return this.attempt >= (this.state === 'portTaken' ? 2 : FAILED_STARTS) && this.state !== 'running';
  }

  async start() {
    const { id, folder, host, port, env } = this.plan;
    this.checkingPort = true;
    const taken = await isPortTaken(host, port);
    this.checkingPort = false;
    if (taken) {
      if (this.stopping) return;
      if (this.state !== 'portTaken') this.say(`${id}: port ${port} is used by another program`);
      this.retry();
      this.enter('portTaken');
      return;
    }
    if (this.stopping) return;
    this.stuck = false;
    this.enter('starting');
    const child = spawn(process.execPath, ['--import', GUARD, 'server.js'], {
      cwd: folder,
      env,
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      windowsHide: true,
    });
    this.child = child;
    const started = Date.now();
    child.stdout?.on('data', (data) => this.log.write(data));
    child.stderr?.on('data', (data) => this.log.write(data));
    child.on('error', (err) => this.say(`${id}: ${err.message}`));
    if (this.onMessage) {
      child.on('message', (message) => this.onMessage?.(message, (answer, sent) => {
        if (child.connected) child.send(answer, () => sent());
        else sent();
      }));
    }
    child.once('close', (code, signal) => {
      this.child = null;
      if (this.stopping) return;
      this.say(`${id}: ended (${signal ?? code})`);
      if (Date.now() - started > STABLE_MS) this.attempt = 0;
      this.retry();
      this.enter('ended');
    });
    this.say(`${id}: started on ${host}:${port}, process ${child.pid}`);
    await this.waitUntilUp(child);
  }

  retry() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.start(), retryDelay(this.attempt++));
  }

  /** Tries at once instead of waiting for its turn, or starts one that is stuck anew. */
  tryNow() {
    if (this.stopping || this.checkingPort) return;
    if (this.stuck && this.child) {
      this.attempt = 0;
      this.child.kill('SIGKILL'); // its end starts the next one
      return;
    }
    if (this.state !== 'portTaken' && this.state !== 'ended') return;
    clearTimeout(this.timer);
    this.attempt = 0;
    void this.start();
  }

  /** @param {import('node:child_process').ChildProcess} child */
  async waitUntilUp(child) {
    const started = Date.now();
    while (this.child === child && !this.stopping) {
      const up = await fetch(`http://127.0.0.1:${this.plan.port}/api/health`, { signal: AbortSignal.timeout(2000) })
        .then((response) => response.ok, () => false);
      if (up && this.child === child && !this.stopping) {
        this.stuck = false;
        this.enter('running');
        this.say(`${this.plan.id}: running`);
        return;
      }
      if (!this.stuck && this.child === child && !this.stopping && Date.now() - started > STUCK_MS) {
        this.stuck = true;
        this.say(`${this.plan.id}: does not answer`);
        this.enter('starting');
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  async stop() {
    this.stopping = true;
    this.state = 'stopped';
    clearTimeout(this.timer);
    const child = this.child;
    if (!child || child.exitCode !== null) return;
    const closed = new Promise((resolve) => child.once('close', resolve));
    const kill = setTimeout(() => child.kill('SIGKILL'), STOP_MS);
    if (child.connected) child.send('stop', () => undefined);
    else child.kill('SIGKILL');
    await closed;
    clearTimeout(kill);
  }
}
