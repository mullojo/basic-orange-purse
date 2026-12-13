import test from 'node:test';
import assert from 'node:assert/strict';
import { backupStatus, checkCoverage, quickRestoreBuffer } from '../backup-status.js';

test('quick restore reminders track the branch closest to the saved buffer limit', () => {
  const progress = { checked: { next: [2, 5] } };
  assert.equal(quickRestoreBuffer({ checked: { at: 1 } }, [11, 7]), null);
  assert.equal(quickRestoreBuffer(progress, [11, 7]), 1);
  assert.equal(quickRestoreBuffer(progress, [12, 7]), 0);
  assert.equal(quickRestoreBuffer(progress, [13, 7]), -1);
  assert.equal(quickRestoreBuffer({ ...progress, exported: { next: [13, 7] } }, [13, 7]), 10);
  assert.equal(quickRestoreBuffer({ checked: { next: [245, 0] } }, [250, 0]), 10);
});

test('backup coverage checks purse identity, both branches and retirement history', () => {
  const current = { seed: 'same purse', next: [3, 2], retired: ['old address'] };
  assert.equal(checkCoverage({ ...current, seed: 'different purse' }, current), 'different');
  assert.equal(checkCoverage({ ...current, next: [3, 1] }, current), 'older');
  assert.equal(checkCoverage({ ...current, next: [2, 2] }, current), 'older');
  assert.equal(checkCoverage({ ...current, retired: [] }, current), 'older');
  assert.equal(checkCoverage({ ...current, next: [4, 2], retired: ['other', 'old address'] }, current), 'current');
});

test('a successful check stays green across local changes and newer downloads', () => {
  assert.equal(backupStatus({}), 'new');
  const exported = { revision: 0, at: 1 };
  const checked = { revision: 0, at: 2 };
  assert.equal(backupStatus({ exported }), 'exported');
  assert.equal(backupStatus({ exported, checked }), 'checked');
  assert.equal(backupStatus({ exported: { at: 3 }, checked }), 'checked');
});
