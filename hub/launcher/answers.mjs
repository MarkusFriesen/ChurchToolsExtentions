// What the hub may ask the launcher, for its settings page and the button that turns everything off. The questions come
// over the channel between the two processes, which no other program has. They are checked here again: the hub is the
// one server that others can reach.
import { readAddresses } from './addresses.mjs';
import { findChurchTools } from './churchTools.mjs';

/** @typedef {import('../../src/lib/hubSettings').LauncherAnswers} Answers */

/**
 * @param {{ hub: import('./hub.mjs').Hub, autostart: import('./autostart.mjs').Autostart, quit: () => void }} options
 * @returns {import('./supervisor.mjs').OnMessage}
 */
export function createAnswers({ hub, autostart, quit }) {
  /** @type {Record<string, (question: Record<string, unknown>) => Promise<object>>} */
  const answers = {
    start: async () => ({ askAutostart: autostart.mustAsk && !hub.config.autostartAsked }),
    settings: async () => ({
      run: hub.servers.get('hub')?.child?.pid ?? 0,
      addresses: { churchTools: hub.config.churchTools, clickTrackOnline: hub.config.clickTrackOnline },
      servers: hub.states(),
      autostart: await autostart.read(),
    }),
    save: async ({ addresses }) => {
      const read = readAddresses(addresses);
      if ('problems' in read) return read;
      if (await findChurchTools(read.addresses.churchTools) === 'wrong') {
        return { problems: { churchTools: 'notChurchTools' } };
      }
      return { restarts: hub.change(read.addresses) };
    },
    restart: async ({ server }) => {
      if (server === 'clickTrack') hub.servers.get('clickTrack')?.tryNow();
      return { ok: true };
    },
    autostart: async ({ on }) => {
      if (typeof on === 'boolean') {
        await autostart.write(on);
        hub.save({ autostartAsked: true });
      }
      return { autostart: await autostart.read() };
    },
    quit: async () => ({ ok: true }),
  };

  return (message, reply) => {
    if (message === null || typeof message !== 'object') return;
    const { songsHub, ask, ...question } = /** @type {Record<string, unknown>} */ (message);
    if (typeof songsHub !== 'string' || typeof ask !== 'string' || !Object.hasOwn(answers, ask)) return;
    answers[ask](question).then(
      (answer) => reply({ songsHub, answer }, () => { if (ask === 'quit') quit(); }),
      (err) => {
        hub.log.line(`${ask}: ${err instanceof Error ? err.message : 'unknown error'}`);
        reply({ songsHub }, () => undefined);
      },
    );
  };
}
