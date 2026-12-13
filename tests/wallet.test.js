import test from 'node:test';
import assert from 'node:assert/strict';
import { Transaction } from '@scure/btc-signer';
import {
  MAX_ADDRESSES, PROFILE, buildTransaction, derive, discoverWallet, encryptWallet, entryFor, newWallet,
  planPayment, random, recipientFor, reserve, restoreBackup, sweepPayment, wrapRecovery
} from '../wallet.js';

const seed = '01'.repeat(32);
const receive = entryFor(seed, 0, 0);
const change = entryFor(seed, 1, 0);
const recipient = recipientFor(entryFor('02'.repeat(32), 0, 0).address, 5000);

test('quick restore checks saved counts plus ten on both branches across unused addresses', async () => {
  const saved = { seed, next: [2, 1], retired: [] };
  const recovered = await discoverWallet(saved, async entries => {
    assert.equal(entries.length, 23);
    assert.deepEqual(entries.filter(e => e.branch === 0).map(e => e.index), Array.from({ length: 12 }, (_, i) => i));
    assert.deepEqual(entries.filter(e => e.branch === 1).map(e => e.index), Array.from({ length: 11 }, (_, i) => i));
    return entries.map(entry => ({ entry, used: entry.branch === 0 && entry.index === 11, exposure: 'concealed', coins: [] }));
  }, { full: false });
  assert.deepEqual(recovered.wallet.next, [12, 1]);
  assert.deepEqual(saved.next, [2, 1]);
});

test('restore discovers funds near the end of both branches from an older backup', async () => {
  const saved = { seed, next: [1, 0], retired: [receive.address] };
  const recovered = await discoverWallet(saved, async (entries, retired) => {
    assert.equal(entries.length, 2 * MAX_ADDRESSES);
    assert.equal(new Set(entries.map(entry => entry.address)).size, 2 * MAX_ADDRESSES);
    assert.ok(retired.has(receive.address));
    return entries.map(entry => {
      const used = entry.index === MAX_ADDRESSES - 1 - entry.branch;
      const exposure = retired.has(entry.address) || (used && entry.branch === 0) ? 'exposed' : 'concealed';
      return { entry, used, exposure, coins: used ? [{ sats: 5000 }] : [] };
    });
  });
  assert.deepEqual(saved.next, [1, 0]);
  assert.deepEqual(saved.retired, [receive.address]);
  assert.deepEqual(recovered.wallet.next, [MAX_ADDRESSES, MAX_ADDRESSES - 1]);
  assert.equal(recovered.wallet.recovered, true);
  assert.deepEqual(recovered.wallet.retired, [receive.address, entryFor(seed, 0, MAX_ADDRESSES - 1).address]);
  assert.deepEqual(recovered.groups.filter(group => group.coins.length).map(group => group.entry.branch), [0, 1]);
  assert.equal(recovered.groups.length, 2 * MAX_ADDRESSES - 1);
});

function funding() {
  const tx = new Transaction();
  derive(seed, 0, 0, payment => {
    tx.addOutput({ script: payment.script, amount: 4000n });
    tx.addOutput({ script: payment.script, amount: 12000n });
  });
  tx.addInput({ txid: '11'.repeat(32), index: 0, finalScriptSig: Uint8Array.of(1, 0) });
  const raw = tx.hex;
  const parsed = Transaction.fromRaw(Buffer.from(raw, 'hex'));
  const coins = [4000, 12000].map((sats, vout) => ({ txid: parsed.id, vout, sats, confirmed: true }));
  return { raw, coins };
}

test('a local spend drains both deposits to the same key and reveals that key in each witness', () => {
  const { raw, coins } = funding();
  const plan = planPayment([{ entry: receive, exposure: 'concealed', coins }], [recipient], 2);
  assert.equal(plan.inputs.length, 2);
  assert.notEqual(receive.address, change.address);
  const signed = buildTransaction(plan, [raw, raw], seed, change);
  const tx = Transaction.fromRaw(Buffer.from(signed.hex, 'hex'));
  assert.equal(tx.id, signed.id);
  assert.equal(tx.inputsLength, 2);
  for (let n = 0; n < 2; n++) assert.equal(tx.getInput(n).finalScriptWitness[1].length, 33);
  assert.equal(tx.getOutput(1).amount, BigInt(plan.change));
  assert.ok(16000n - tx.getOutput(0).amount - tx.getOutput(1).amount >= BigInt(signed.vsize * 2));
});

test('corrupt prevout amounts and unconfirmed sibling coins block a payment', () => {
  const { raw, coins } = funding();
  assert.throws(() => planPayment([{ entry: receive, exposure: 'concealed', coins: [coins[0], { ...coins[1], confirmed: false }] }], [recipient], 2), /whole-key/);
  const group = { entry: receive, exposure: 'exposed', coins: coins.map(c => ({ ...c, sats: c.sats + 1 })) };
  const plan = planPayment([group], [recipient], 2);
  assert.throws(() => buildTransaction(plan, [raw, raw], seed, change), /Previous output/);
});

test('a recovery sweep creates no change and rejects a mainnet recipient', () => {
  const { raw, coins } = funding();
  const plan = sweepPayment([{ entry: receive, coins }], [recipient], 2);
  assert.equal(plan.change, 0);
  assert.equal(plan.recipients[0].sats + plan.fee, 16000);
  const signed = buildTransaction(plan, [raw, raw], seed, null);
  assert.equal(Transaction.fromRaw(Buffer.from(signed.hex, 'hex')).outputsLength, 1);
  assert.throws(() => recipientFor('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', 5000));
});

test('authenticated phase 1 backups preserve reservation and retirement data', async () => {
  const wallet = newWallet();
  const key = random(32), passphrase = 'Synthetic test passphrase only';
  wallet.retired.push(reserve(wallet, 0).address);
  reserve(wallet, 1);
  const backup = { profile: PROFILE, vault: encryptWallet(key, wallet), recovery: await wrapRecovery(key, passphrase) };
  const restored = await restoreBackup(backup, passphrase);
  assert.deepEqual(restored.wallet, wallet);
  assert.deepEqual(restored.key, key);
  await assert.rejects(restoreBackup(backup, 'wrong passphrase'));
  await assert.rejects(restoreBackup({ ...backup, profile: 'old' }, passphrase), /different purse format/);
  await assert.rejects(restoreBackup({ ...backup, vault: { ...backup.vault, data: '00' + backup.vault.data } }, passphrase));
});
