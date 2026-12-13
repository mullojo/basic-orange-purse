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
