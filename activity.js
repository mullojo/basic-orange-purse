const txidPattern = /^[a-f0-9]{64}$/;

export function summarizeActivity(transactions, addresses) {
  const rows = new Map();
  const own = output => addresses.has(output?.scriptpubkey_address);
  const value = output => {
    if (!Number.isSafeInteger(output.value) || output.value < 0) throw new Error('Invalid transaction amount.');
    return output.value;
  };
  for (const tx of transactions) {
    if (!txidPattern.test(tx?.txid ?? '') || typeof tx.status?.confirmed !== 'boolean' ||
        !Array.isArray(tx.vin) || !Array.isArray(tx.vout)) throw new Error('Invalid transaction history.');
    if (rows.get(tx.txid)?.confirmed) continue;
    const inputs = tx.vin.map(input => input?.prevout).filter(own);
    const outputs = tx.vout.filter(own);
    if (!inputs.length && !outputs.length) continue;
    const change = outputs.reduce((sum, output) => sum + value(output), 0)
      - inputs.reduce((sum, output) => sum + value(output), 0);
    const internal = inputs.length === tx.vin.length && outputs.length === tx.vout.length;
    rows.set(tx.txid, {
      id: tx.txid, change, label: internal ? 'Moved within purse' : change < 0 ? 'Sent' : change > 0 ? 'Received' : 'Purse activity',
      confirmed: tx.status.confirmed,
      time: tx.status.confirmed && Number.isSafeInteger(tx.status.block_time) &&
        tx.status.block_time > 0 && tx.status.block_time < 8.64e12 ? tx.status.block_time * 1000 : null
    });
  }
  return [...rows.values()].sort((a, b) => Number(a.confirmed) - Number(b.confirmed) || (b.time ?? 0) - (a.time ?? 0));
}
