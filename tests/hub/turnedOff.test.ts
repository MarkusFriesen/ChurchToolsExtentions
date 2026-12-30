import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

const kept = new Map<string, string>();
const sessionStorage = {
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, value: string) => kept.set(key, value),
  removeItem: (key: string) => kept.delete(key),
};
let up = true;
let asked = 0;
Object.assign(globalThis, {
  window: { sessionStorage }, BroadcastChannel: undefined,
  fetch: async () => {
    asked++;
    if (!up) throw new TypeError('fetch failed');
    return new Response('{"ok":true}');
  },
});
let loads = 0;
/** The module as a page has it that was just loaded. */
async function loadPage(): Promise<typeof import('@/lib/client/turnedOff')> {
  const page = await import(new URL(`../../src/lib/client/turnedOff.ts?${++loads}`, import.meta.url).href);
  await new Promise((resolve) => setImmediate(resolve));
  return page;
}

beforeEach(() => { kept.clear(); up = true; asked = 0; });

test('turned off stays turned off when the tab is loaded again', async () => {
  const page = await loadPage();
  assert.equal(page.isTurnedOff(), false);
  up = false;
  page.announceOff();
  assert.equal(page.isTurnedOff(), true);
  assert.equal((await loadPage()).isTurnedOff(), true);
  assert.equal((await loadPage()).isTurnedOff(), true);
});

test('when Songs Hub runs again, so does the page', async () => {
  (await loadPage()).announceOff();
  assert.equal((await loadPage()).isTurnedOff(), false);
  up = false;
  assert.equal((await loadPage()).isTurnedOff(), false);
});

test('a page that was not turned off asks for nothing', async () => {
  await loadPage();
  assert.equal(asked, 0);
});
