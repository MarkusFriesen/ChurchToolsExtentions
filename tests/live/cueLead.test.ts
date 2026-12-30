import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LiveCue } from '@/lib/pageCue';
import { admitCue, LEAD_SILENT_MS, loseLead, newCueLead } from '@/lib/server/cueLead';

const ANNA = 1;
const BEN = 2;

const cue = (play: string, more: Partial<LiveCue> = {}): LiveCue =>
  ({ songId: 1, arrangementId: 1, position: 1, play, seq: 1, ...more });

function event() {
  const room = newCueLead();
  return { room, admit: (c: LiveCue, sender: number, at: number) => admitCue(room, c, sender, at) };
}

test('only the person who leads can go on, start the next song or stop', () => {
  const { admit } = event();
  assert.ok(admit(cue('a'), ANNA, 0));
  assert.ok(!admit(cue('b'), BEN, 1000));
  assert.ok(!admit(cue('b', { stop: true }), BEN, 1000));
  assert.ok(!admit(cue('a'), BEN, 1000));
  assert.ok(!admit(cue('a', { stop: true }), BEN, 1000));
  assert.ok(admit(cue('a'), ANNA, 2000));
  assert.ok(admit(cue('c'), ANNA, 3000));
  assert.ok(admit(cue('c', { stop: true }), ANNA, 4000));
  assert.ok(admit(cue('d'), BEN, 4000));
});

test('a run that has stopped is over, also if the stop overtook its start', () => {
  const { admit } = event();
  admit(cue('a'), ANNA, 0);
  assert.ok(!admit(cue('b', { stop: true }), ANNA, 0));
  assert.ok(!admit(cue('b'), ANNA, 0));
  assert.ok(admit(cue('a', { stop: true }), ANNA, 0));
  assert.ok(!admit(cue('a'), ANNA, 0));
});

test('a run that was replaced does not push the new one aside, but goes on when that has stopped', () => {
  const { admit } = event();
  admit(cue('a'), ANNA, 0);
  admit(cue('b'), ANNA, 0);
  assert.ok(!admit(cue('a'), ANNA, 100));
  admit(cue('b', { stop: true }), ANNA, 200);
  assert.ok(admit(cue('a'), ANNA, 300));
});

test('somebody else can take over after 30 s of silence, or three times aliveMs', () => {
  for (const [aliveMs, silent] of [[undefined, LEAD_SILENT_MS], [4000, 12_000], [60_000, 180_000]] as const) {
    const more = { aliveMs };
    const { admit } = event();
    admit(cue('a', more), ANNA, 0);
    assert.ok(!admit(cue('b'), BEN, silent - 1));
    assert.ok(admit(cue('b'), BEN, silent));
    assert.ok(!admit(cue('a', more), ANNA, silent + 1));
  }
});

test('a run the server has given up frees the lead, but goes on if nobody took it', () => {
  const { room, admit } = event();
  admit(cue('a', { aliveMs: 4000 }), ANNA, 0);
  loseLead(room, 'other');
  assert.ok(!admit(cue('b'), BEN, 0));
  loseLead(room, 'a');
  assert.ok(admit(cue('a', { aliveMs: 4000 }), ANNA, 0));
  assert.ok(!admit(cue('b'), BEN, 0));
  loseLead(room, 'a');
  assert.ok(admit(cue('b'), BEN, 0));
  assert.ok(!admit(cue('a'), ANNA, 0));
});

test('20 cues at once, 10 a second; a stop always', () => {
  const { admit } = event();
  const passed = (at: number) => Array.from({ length: 50 }, () => admit(cue('a'), ANNA, at)).filter(Boolean).length;
  assert.equal(passed(10_000), 20);
  assert.equal(passed(10_500), 5);
  assert.ok(admit(cue('a', { stop: true }), ANNA, 10_500));
});
