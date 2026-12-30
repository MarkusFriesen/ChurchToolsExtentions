import assert from 'node:assert/strict';
import { test } from 'node:test';
import { musicDirectorJoinUrl, parseClickTrackInfo } from '@/lib/server/hub/musicDirector';

test('takes the pairing code and the services from ClickTrack', () => {
  const info = parseClickTrackInfo({ ok: true, app: 'clicktrack', code: '73QPGC', events: [202612271, 'x', -1, 5] });
  assert.deepEqual(info, { code: '73QPGC', events: [202612271, 5], savedAt: {} });
});

test('takes when each was saved, if this ClickTrack says it', () => {
  const read = (savedAt: unknown) =>
    parseClickTrackInfo({ ok: true, app: 'clicktrack', code: '73QPGC', events: [5, 6], savedAt })?.savedAt;
  assert.deepEqual(read({ 5: '2026-12-26T12:00:00.000Z', 6: 'yesterday', 7: 3 }), { 5: '2026-12-26T12:00:00.000Z' });
  for (const other of [null, 'x', ['2026-12-26T12:00:00.000Z']]) assert.deepEqual(read(other), {});
});

test('does not take the answer of another program', () => {
  assert.equal(parseClickTrackInfo({ ok: true, code: '73QPGC', events: [] }), null);
  assert.equal(parseClickTrackInfo({ ok: true, app: 'clicktrack', code: 'a&b=c', events: [] }), null);
  assert.equal(parseClickTrackInfo('clicktrack'), null);
  assert.equal(parseClickTrackInfo(null), null);
});

test('the address for the phone is the computer in the Wi-Fi with the port of ClickTrack', () => {
  assert.equal(musicDirectorJoinUrl('192.168.1.20', '3001', '73QPGC'), 'http://192.168.1.20:3001/join?code=73QPGC');
});
