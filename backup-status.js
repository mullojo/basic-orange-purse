import { MAX_ADDRESSES, QUICK_RESTORE_LOOKAHEAD } from './wallet.js';

// Compare recovery data rather than encrypted bytes, which change on every write.
export function checkCoverage(saved, current) {
  if (saved.seed !== current.seed) return 'different';
  const retired = new Set(saved.retired);
  return saved.next.every((count, branch) => count >= current.next[branch]) &&
    current.retired.every(address => retired.has(address)) ? 'current' : 'older';
}

export function backupStatus(progress) {
  if (progress.checked) return 'checked';
  if (progress.exported) return 'exported';
  return 'new';
}
export function quickRestoreBuffer(progress, current) {
  const remainingByCopy = [progress.exported?.next, progress.checked?.next]
    .filter(Boolean)
    .map(counts => Math.min(...current.map((count, branch) => {
      if (counts[branch] + QUICK_RESTORE_LOOKAHEAD >= MAX_ADDRESSES) return QUICK_RESTORE_LOOKAHEAD;
      return counts[branch] + QUICK_RESTORE_LOOKAHEAD - count;
    })));
  return remainingByCopy.length ? Math.max(...remainingByCopy) : null;
}
