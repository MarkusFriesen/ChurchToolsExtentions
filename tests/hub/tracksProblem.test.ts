import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tracksProblem } from '@/lib/client/tracksProblem';

const copy = { id: 7, savedAt: '2026-12-26T12:00:00.000Z', failed: 0 };
const [before, after] = ['2026-12-23T18:00:00.000Z', '2026-12-26T12:00:03.000Z'];

test('after a reload, click tracks older than the chord sheets are named', () => {
  assert.equal(tracksProblem(copy, { missing: false, savedAt: before }), 'old');
  assert.equal(tracksProblem(copy, { missing: false, savedAt: after }), null);
  assert.equal(tracksProblem(copy, { missing: true }), 'missing');
});

test('the tab of a failed download says why, until newer click tracks are there', () => {
  const failed = { ...copy, tracks: 'tooOld' } as const;
  assert.equal(tracksProblem(failed, { missing: true }), 'tooOld');
  assert.equal(tracksProblem(failed, { missing: false, savedAt: before }), 'tooOld');
  assert.equal(tracksProblem(failed, { missing: false, savedAt: after }), null);
});

test('right after a download the time of ClickTrack may still be the one before', () => {
  assert.equal(tracksProblem({ ...copy, tracks: 'saved' }, { missing: false, savedAt: before }), null);
  assert.equal(tracksProblem({ ...copy, tracks: 'saved' }, { missing: true }), 'missing');
});

test('an older ClickTrack gives no times', () => {
  assert.equal(tracksProblem(copy, { missing: false }), null);
  assert.equal(tracksProblem({ ...copy, tracks: 'refused' }, { missing: false }), 'refused');
});
