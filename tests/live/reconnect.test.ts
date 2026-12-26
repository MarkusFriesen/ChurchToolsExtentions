import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Retry } from '@/lib/client/liveSync/retry';
import { ServerClock, ServerClocks } from '@/lib/client/liveSync/serverClock';

/** The time on the server's clock after a message, as the device sees it. */
function hear(clock: ServerClock, sentAt: number, at: number): number {
  clock.heard(sentAt, at);
  return clock.at(at);
}

test('the quickest message tells how late the others are', () => {
  const clock = new ServerClock();
  assert.equal(hear(clock, 1000, 501_000), 1000);
  assert.equal(hear(clock, 3000, 503_050), 3050);
  assert.equal(hear(clock, 5000, 509_000), 9000); // stuck for 4 s
  assert.equal(hear(clock, 9000, 508_980), 9000); // quicker than all before
  assert.equal(clock.heard(11_000, 511_500), false);
  assert.equal(clock.heard(13_000, 512_970), true);
});

test('a clock that stood still for long is another clock', () => {
  const clock = new ServerClock();
  clock.heard(9_000_000, 9_500_000);
  assert.equal(hear(clock, 2000, 9_510_000), 2000);
  assert.equal(hear(clock, 4000, 9_513_000), 5000);
});

test('a server that has restarted has another clock, also when the difference is small', () => {
  const clocks = new ServerClocks();
  clocks.hello('one');
  assert.deepEqual(clocks.sent(20_000, 100_000), [20_000, clocks.current]);
  const old = clocks.current;
  // the stream broke, but it is the same server: what is known about its clock stays
  clocks.hello('one');
  assert.equal(clocks.current, old);
  // up for 20 s, it starts again and is at 1 s when the device is at 105 s: 24 s apart
  clocks.hello('two');
  const [sentAt, clock] = clocks.sent(1000, 105_000);
  assert.deepEqual([sentAt, clock.at(105_000)], [1000, 1000]);
  // a plan of the time before still knows what time it is
  assert.equal(old.at(105_000), 25_000);
});

test('an older server without times: the cue counts as sent just now', () => {
  const [sentAt, clock] = new ServerClocks().sent(undefined, 7000);
  assert.deepEqual([sentAt, clock.at(7500)], [7000, 7500]);
});

test('attempts to connect again: the first ones come quickly, then less and less often', () => {
  const retry = new Retry(() => 0.5);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(() => retry.nextWait(false)), [200, 500, 1000, 2000, 4000, 4000]);
  retry.connected(40);
  assert.equal(retry.nextWait(false), 200);
  retry.turnedAway();
  assert.equal(retry.nextWait(true), 15_000);
});

test('devices do not come back at the same moment', () => {
  assert.equal(new Retry(() => 0).nextWait(false), 140);
  assert.equal(new Retry(() => 0.999999).nextWait(false), 260);
  const waits = new Set(Array.from({ length: 50 }, () => new Retry().nextWait(false)));
  assert.ok(waits.size > 10);
});

test('an attempt gets at least 4 s, and more when others have failed', () => {
  const retry = new Retry();
  assert.equal(retry.timeout(), 15_000); // never connected: it may just be slow
  retry.connected(40);
  const timeouts = Array.from({ length: 10 }, () => {
    const timeout = retry.timeout();
    retry.nextWait(false);
    return timeout / 1000;
  });
  assert.deepEqual(timeouts, [4, 4, 4, 8, 15, 8, 8, 8, 8, 15]);
  retry.connected(1500);
  assert.equal(retry.timeout(), 6000);
});
