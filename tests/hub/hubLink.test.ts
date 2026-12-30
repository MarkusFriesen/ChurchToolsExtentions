import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { hubLiveUrl, parseHubLink } from '@/lib/hubLink';
import { getHubLinkUrl } from '@/lib/server/config';

afterEach(() => {
  delete process.env.HUB_LINK_URL;
  delete process.env.HUB_MODE;
});

test('an address of the hub is cut down to its origin', () => {
  assert.equal(parseHubLink(' http://192.168.1.20:3000/hub/join?code=ABC#x '), 'http://192.168.1.20:3000');
  assert.equal(parseHubLink('https://hub.example.org'), 'https://hub.example.org');
  assert.equal(hubLiveUrl('http://192.168.1.20:3000'), 'http://192.168.1.20:3000/live');
});

test('what is no plain http(s) address gives no link', () => {
  for (const bad of ['', '   ', '192.168.1.20:3000', 'javascript:alert(1)', 'data:text/html,x', 'ftp://hub', 'file:///c:/x',
    'http://user:secret@192.168.1.20:3000', 'http://user@hub', null, undefined, 42, { href: 'http://hub' }]) {
    assert.equal(parseHubLink(bad), null, String(bad));
  }
});

test('the server names the hub only when HUB_LINK_URL is set, and never as the hub itself', () => {
  assert.equal(getHubLinkUrl(), null);
  process.env.HUB_LINK_URL = 'http://192.168.1.20:3000/';
  assert.equal(getHubLinkUrl(), 'http://192.168.1.20:3000');
  process.env.HUB_LINK_URL = 'not an address';
  assert.equal(getHubLinkUrl(), null);
  process.env.HUB_LINK_URL = 'http://192.168.1.20:3000';
  process.env.HUB_MODE = 'offline';
  assert.equal(getHubLinkUrl(), null);
});
