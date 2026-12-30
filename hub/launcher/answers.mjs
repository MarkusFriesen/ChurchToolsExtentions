// What the hub may ask the launcher, for its settings page and the button that turns everything off. The questions come
// over the channel between the two processes, which no other program has. They are checked here again: the hub is the
// one server that others can reach.
import { readAddresses } from './addresses.mjs';
import { findChurchTools, findClickTrack } from './services.mjs';

/** @typedef {import('../../src/lib/hubSettings').LauncherAnswers} Answers */

/**
 * @param {{ hub: import('./hub.mjs').Hub, autostart: import('./autostart.mjs').Autostart, quit: () => void }} options
 * @returns {import('./supervisor.mjs').OnMessage}
 */
export function createAnswers({ hub, autostart, quit }) {
  /**
   * `afterwards`: what may only happen once the answer is out, as it stops the server that passes it on to the page.
   * @type {Record<string,
   *   (question: Record<string, unknown>, afterwards: (step: () => void) => void) => Promise<object>>}
   */
  const answers = {
    mustAskAutostart: async () => ({ askAutostart: autostart.mustAsk && !hub.config.autostartAsked }),
    settings: async () => ({
      run: hub.servers.get('hub')?.child?.pid ?? 0,
      addresses: { churchTools: hub.config.churchTools, clickTrackOnline: hub.config.clickTrackOnline },
      servers: hub.states(),
      autostart: await autostart.read(),
    }),
    save: async ({ addresses }, afterwards) => {
      const read = readAddresses(addresses);
      if ('problems' in read) return read;
      const { churchTools, clickTrackOnline } = read.addresses;
      const found = await Promise.all([
        findChurchTools(churchTools), clickTrackOnline ? findClickTrack(clickTrackOnline) : 'unknown',
      ]);
      const problems = {
        ...(found[0] === 'wrong' && { churchTools: 'notChurchTools' }),
        ...(found[1] === 'wrong' && { clickTrackOnline: 'noClickTrack' }),
      };
      if (Object.keys(problems).length) return { problems };
      hub.save(read.addresses);
      afterwards(() => void hub.update());
      return { restarts: hub.outdated().some(({ id }) => id === 'hub') };
    },
    startClickTrack: async () => {
      hub.servers.get('clickTrack')?.tryNow();
      return { ok: true };
    },
    autostart: async ({ on }) => {
      if (typeof on === 'boolean') {
        await autostart.write(on);
        hub.save({ autostartAsked: true });
      }
      return { autostart: await autostart.read() };
    },
    quit: async (_, afterwards) => {
      afterwards(quit);
      return { ok: true };
    },
  };

  return (message, reply) => {
    if (message === null || typeof message !== 'object') return;
    const { songsHub, ask, ...question } = /** @type {Record<string, unknown>} */ (message);
    if (typeof songsHub !== 'string' || typeof ask !== 'string' || !Object.hasOwn(answers, ask)) return;
    let afterwards = () => undefined;
    answers[ask](question, (step) => { afterwards = step; }).then(
      (answer) => reply({ songsHub, answer }, () => afterwards()),
      (err) => {
        hub.log.line(`${ask}: ${err instanceof Error ? err.message : 'unknown error'}`);
        reply({ songsHub }, () => undefined);
      },
    );
  };
}
