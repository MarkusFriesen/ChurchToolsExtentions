import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Retry } from '@/lib/client/liveSync/retry';
import { ServerClock } from '@/lib/client/liveSync/serverClock';

test('the quickest message tells when a late one was sent', () => {
  const clock = new ServerClock();
  assert.equal(clock.heard(1000, 501_000), 501_000);
  assert.equal(clock.heard(3000, 503_050), 503_000);
  assert.equal(clock.heard(5000, 509_000), 505_000); // stuck for 4 s
  assert.equal(clock.heard(9000, 508_980), 508_980); // quicker than all before
});

test('a server that has restarted has another clock', () => {
  const clock = new ServerClock();
  clock.heard(9_000_000, 9_500_000);
  assert.equal(clock.heard(2000, 9_510_000), 9_510_000);
  assert.equal(clock.heard(4000, 9_513_000), 9_512_000);
});

test('attempts to connect again come quickly and do not hang', () => {
  const retry = new Retry();
  assert.equal(retry.timeout(), 15_000); // never connected: it may just be slow
  retry.connected(40);
  assert.deepEqual([1, 2, 3, 4].map(() => retry.nextWait(false)), [200, 500, 1000, 1000]);
  assert.equal(retry.timeout(), 15_000); // now and then with patience
  retry.nextWait(false);
  assert.equal(retry.timeout(), 1500);
  retry.connected(1000);
  assert.equal(retry.timeout(), 4000);
  retry.turnedAway();
  assert.equal(retry.nextWait(true), 15_000);
});
