import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drummerJoinUrl, parseClickTrackInfo } from '@/lib/server/hub/drummer';

test('takes the pairing code and the services from ClickTrack', () => {
  const info = parseClickTrackInfo({ ok: true, app: 'clicktrack', code: '73QPGC', events: [202612271, 'x', -1, 5] });
  assert.deepEqual(info, { code: '73QPGC', events: [202612271, 5] });
});

test('does not take the answer of another program', () => {
  assert.equal(parseClickTrackInfo({ ok: true, code: '73QPGC', events: [] }), null);
  assert.equal(parseClickTrackInfo({ ok: true, app: 'clicktrack', code: 'a&b=c', events: [] }), null);
  assert.equal(parseClickTrackInfo('clicktrack'), null);
  assert.equal(parseClickTrackInfo(null), null);
});

test('the address for the phone is the computer in the Wi-Fi with the port of ClickTrack', () => {
  assert.equal(drummerJoinUrl('192.168.1.20', '3001', '73QPGC'), 'http://192.168.1.20:3001/join?code=73QPGC');
});
