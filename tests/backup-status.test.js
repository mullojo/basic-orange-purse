import test from 'node:test';
import assert from 'node:assert/strict';
import { backupStatus, checkCoverage } from '../backup-status.js';

test('backup coverage checks purse identity, both branches and retirement history', () => {
  const current = { seed: 'same purse', next: [3, 2], retired: ['old address'] };
  assert.equal(checkCoverage({ ...current, seed: 'different purse' }, current), 'different');
  assert.equal(checkCoverage({ ...current, next: [3, 1] }, current), 'older');
  assert.equal(checkCoverage({ ...current, next: [2, 2] }, current), 'older');
  assert.equal(checkCoverage({ ...current, retired: [] }, current), 'older');
  assert.equal(checkCoverage({ ...current, next: [4, 2], retired: ['other', 'old address'] }, current), 'current');
});

test('download is distinct from a verified file and activity makes both stale', () => {
  assert.equal(backupStatus({}, 0), 'new');
  const exported = { revision: 0, at: 1 };
  const checked = { revision: 0, at: 2 };
  assert.equal(backupStatus({ exported }, 0), 'exported');
  assert.equal(backupStatus({ exported, checked }, 0), 'checked');
  assert.equal(backupStatus({ exported, checked }, 1), 'older');
  assert.equal(backupStatus({ exported: { revision: 1 }, checked }, 1), 'exported');
});
