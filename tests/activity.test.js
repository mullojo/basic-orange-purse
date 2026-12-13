import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeActivity } from '../activity.js';

const output = (address, value) => ({ scriptpubkey_address: address, value });
const own = new Set(['receive', 'change']);
const receive = {
  txid: 'a'.repeat(64), status: { confirmed: false },
  vin: [{ prevout: output('external', 5100) }],
  vout: [output('receive', 5000)]
};
const send = {
  txid: 'b'.repeat(64), status: { confirmed: true, block_time: 1797000000 },
  vin: [{ prevout: output('receive', 5000) }],
  vout: [output('external', 2000), output('change', 2800)]
};

test('activity retains pending deposits and counts change once across addresses', () => {
  const rows = summarizeActivity([send, receive, send], own);
  assert.deepEqual(rows.map(({ label, change, confirmed }) => [label, change, confirmed]), [
    ['Received', 5000, false], ['Sent', -2200, true]
  ]);
});

test('a confirmed observation supersedes the pending copy', () => {
  const confirmed = { ...receive, status: send.status };
  assert.equal(summarizeActivity([confirmed, receive], own)[0].confirmed, true);
  assert.equal(summarizeActivity([receive, confirmed], own)[0].confirmed, true);
});

test('activity distinguishes an internal transfer and rejects unsafe explorer IDs', () => {
  const internal = { ...send, vout: [output('change', 4800)] };
  assert.equal(summarizeActivity([internal], own)[0].label, 'Moved within purse');
  assert.throws(() => summarizeActivity([{ ...send, txid: '../bad' }], own), /Invalid transaction history/);
});
