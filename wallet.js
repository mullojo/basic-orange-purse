import { HDKey } from '@scure/bip32';
import { Address, OutScript, Transaction, p2wpkh } from '@scure/btc-signer';
import { TEST_NETWORK } from '@scure/btc-signer/utils.js';
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { argon2idAsync } from '@noble/hashes/argon2.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha512 } from '@noble/hashes/sha2.js';

export const PROFILE = 'orange-purse-testnet4-v1';
export const MAX_ADDRESSES = 250;
export const QUICK_RESTORE_LOOKAHEAD = 10;
export const MAX_SATS = 2_100_000_000_000_000;
export const random = n => crypto.getRandomValues(new Uint8Array(n));
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const context = encoder.encode(PROFILE);
const KDF = Object.freeze({ m: 65536, t: 3, p: 1, dkLen: 32 });
const hex = bytes => bytes.toHex ? bytes.toHex() : Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
export function bytes(value, size) {
  if (typeof value !== 'string' || !/^(?:[0-9a-f]{2})+$/.test(value) || (size !== undefined && value.length !== size * 2)) throw new Error('Invalid encoded data.');
  return Uint8Array.from(value.match(/../g), n => parseInt(n, 16));
}

export function derive(seed, branch, index, fn) {
  if (![0, 1].includes(branch) || !Number.isInteger(index) || index < 0 || index >= MAX_ADDRESSES) throw new Error('Invalid derivation index.');
  const seedBytes = bytes(seed, 32);
  const nodes = [];
  try {
    nodes.push(HDKey.fromMasterSeed(seedBytes));
    for (const step of [84 + 2 ** 31, 1 + 2 ** 31, 2 ** 31, branch, index]) {
      nodes.push(nodes.at(-1).deriveChild(step));
    }
    const child = nodes.at(-1);
    return fn(p2wpkh(child.publicKey, TEST_NETWORK), child.privateKey);
  } finally {
    seedBytes.fill(0);
    for (const node of nodes) node.wipePrivateData();
  }
}

export const entryFor = (seed, branch, index) => derive(seed, branch, index, output => ({ branch, index, address: output.address }));
export const newWallet = () => ({ seed: hex(random(32)), next: [0, 0], retired: [] });
export function validateWallet(wallet) {
  bytes(wallet?.seed, 32);
  if (!Array.isArray(wallet.next) || wallet.next.length !== 2 || !wallet.next.every(n => Number.isInteger(n) && n >= 0 && n <= MAX_ADDRESSES)) throw new Error('Invalid address counters.');
  if (wallet.recovered !== undefined && typeof wallet.recovered !== 'boolean') throw new Error('Invalid recovery mode.');
  const addresses = new Set(entriesFor(wallet).map(e => e.address));
  if (!Array.isArray(wallet.retired) || wallet.retired.length > addresses.size || new Set(wallet.retired).size !== wallet.retired.length || !wallet.retired.every(a => addresses.has(a))) throw new Error('Invalid retirement record.');
  return wallet;
}
export function entriesFor(wallet) {
  return wallet.next.flatMap((count, branch) => Array.from({ length: count }, (_, index) => entryFor(wallet.seed, branch, index)));
}
export async function discoverWallet(wallet, scan, { full = true } = {}) {
  const limits = wallet.next.map(count => full ? MAX_ADDRESSES : Math.min(MAX_ADDRESSES, count + QUICK_RESTORE_LOOKAHEAD));
  const entries = entriesFor({ seed: wallet.seed, next: limits });
  const retired = new Set(wallet.retired);
  const groups = await scan(entries, retired);
  const next = [...wallet.next];
  for (const { entry, used, exposure } of groups) {
    if (used) next[entry.branch] = Math.max(next[entry.branch], entry.index + 1);
    if (exposure === 'exposed') retired.add(entry.address);
  }
  // Only show reserved or discovered addresses in the restored purse.
  return {
    wallet: { ...wallet, next, retired: [...retired], recovered: true },
    groups: groups.filter(({ entry }) => entry.index < next[entry.branch])
  };
}
export function reserve(wallet, branch) {
  const entry = entryFor(wallet.seed, branch, wallet.next[branch]);
  wallet.next[branch]++;
  return entry;
}
export function seal(key, plaintext) {
  const nonce = random(24);
  return { nonce: hex(nonce), data: hex(xchacha20poly1305(key, nonce, context).encrypt(plaintext)) };
}
export function open(key, box) {
  if (typeof box?.data !== 'string' || box.data.length > 150000) throw new Error('Invalid vault envelope.');
  const nonce = bytes(box.nonce, 24);
  return xchacha20poly1305(key, nonce, context).decrypt(bytes(box.data));
}
export const encryptWallet = (key, wallet) => seal(key, encoder.encode(JSON.stringify(wallet)));
export const decryptWallet = (key, box) => validateWallet(JSON.parse(decoder.decode(open(key, box))));
export const passkeyKey = (prf, salt) => hkdf(sha512, prf, salt, encoder.encode(PROFILE + '/passkey-wrap'), 32);

export async function wrapRecovery(key, passphrase) {
  const salt = random(16);
  const wrappingKey = await argon2idAsync(passphrase, salt, KDF);
  try { return { salt: hex(salt), box: seal(wrappingKey, key) }; }
  finally { wrappingKey.fill(0); }
}
export async function restoreBackup(backup, passphrase) {
  if (backup?.profile !== PROFILE) throw new Error('This backup is for a different purse format.');
  const wrappingKey = await argon2idAsync(passphrase, bytes(backup.recovery?.salt, 16), KDF);
  try {
    const key = open(wrappingKey, backup.recovery.box);
    try {
      if (key.length !== 32) throw new Error('Invalid vault key.');
      return { key, wallet: decryptWallet(key, backup.vault) };
    } catch (error) { key.fill(0); throw error; }
  } finally { wrappingKey.fill(0); }
}

export function recipientFor(address, sats) {
  const decoded = Address(TEST_NETWORK).decode(address);
  if (!['wpkh', 'wsh', 'tr'].includes(decoded.type) || !address.toLowerCase().startsWith('tb1')) throw new Error('Use a Testnet4 native SegWit address.');
  if (!/^[0-9]+$/.test(String(sats)) || !Number.isSafeInteger(Number(sats)) || Number(sats) < 546 || Number(sats) > MAX_SATS) throw new Error('Enter 546 sats or more as a whole number.');
  return { address: address.toLowerCase(), sats: Number(sats), scriptBytes: OutScript.encode(decoded).length };
}

export const outpoint = coin => `${coin.txid}:${coin.vout}`;
function validateRate(feeRate) {
  if (!Number.isSafeInteger(feeRate) || feeRate < 1 || feeRate > 100) throw new Error('Use a fee rate from 1 to 100 sat/vB.');
}
export function sweepPayment(groups, recipients, feeRate) {
  validateRate(feeRate);
  if (recipients.length !== 1) throw new Error('A sweep needs one destination address.');
  const inputs = groups.flatMap(group => group.coins.map(coin => ({ ...coin, entry: group.entry })));
  if (!inputs.length || inputs.length > 100 || inputs.some(coin => !coin.confirmed)) throw new Error('Sweep needs 1–100 confirmed coins and no pending coins. Wait for confirmations. Larger sets need separate recovery tooling.');
  const fee = (11 + 69 * inputs.length + 9 + recipients[0].scriptBytes) * feeRate;
  const sats = inputs.reduce((sum, coin) => sum + coin.sats, 0) - fee;
  if (!Number.isSafeInteger(sats) || sats < 546 || sats > MAX_SATS) throw new Error('Sweep value cannot cover the fee and minimum payment.');
  return { inputs, recipients: [{ ...recipients[0], sats }], feeRate, fee, change: 0 };
}
export function planPayment(groups, recipients, feeRate) {
  validateRate(feeRate);
  if (recipients.length < 1 || recipients.length > 20) throw new Error('Review between 1 and 20 recipients.');
  const target = recipients.reduce((sum, r) => sum + r.sats, 0);
  if (target > MAX_SATS) throw new Error('Recipient total is too large.');
  const outputBytes = recipients.reduce((sum, r) => sum + r.scriptBytes + 9, 0);
  const eligible = groups.filter(g => g.coins.length && g.coins.every(c => c.confirmed) && g.coins.reduce((sum, c) => sum + c.sats, 0) > g.coins.length * 69 * feeRate);
  eligible.sort((a, b) => Number(b.exposure === 'exposed') - Number(a.exposure === 'exposed') ||
    b.coins.reduce((n, c) => n + c.sats, 0) - a.coins.reduce((n, c) => n + c.sats, 0));
  const inputs = [];
  let value = 0;
  for (const group of eligible) {
    if (inputs.length + group.coins.length > 100) continue;
    for (const coin of group.coins) {
      inputs.push({ ...coin, entry: group.entry });
      value += coin.sats;
    }
    const baseFee = (11 + 69 * inputs.length + outputBytes) * feeRate;
    const change = value - target - baseFee - 31 * feeRate;
    if (change >= 546) return { inputs, recipients, feeRate, change, fee: baseFee + 31 * feeRate };
    if (value >= target + baseFee && value - target <= baseFee + 545) return { inputs, recipients, feeRate, change: 0, fee: value - target };
  }
  throw new Error('No confirmed whole-key groups cover this payment and fee.');
}

export function buildTransaction(plan, previousTransactions, seed, change) {
  const tx = new Transaction();
  for (const [i, input] of plan.inputs.entries()) {
    const previous = Transaction.fromRaw(bytes(previousTransactions[i]), { allowUnknownOutputs: true });
    if (previous.id !== input.txid || input.vout >= previous.outputsLength) throw new Error('Previous transaction does not match the reviewed input.');
    const output = previous.getOutput(input.vout);
    derive(seed, input.entry.branch, input.entry.index, payment => {
      if (output.amount !== BigInt(input.sats) || hex(output.script) !== hex(payment.script) || payment.address !== input.entry.address) throw new Error('Previous output does not match the reviewed amount or signing key.');
    });
    tx.addInput({ txid: input.txid, index: input.vout, witnessUtxo: output });
  }
  for (const r of plan.recipients) tx.addOutputAddress(r.address, BigInt(r.sats), TEST_NETWORK);
  if (plan.change) tx.addOutputAddress(change.address, BigInt(plan.change), TEST_NETWORK);
  if (tx.fee !== BigInt(plan.fee)) throw new Error('Transaction fee changed.');
  for (const [i, input] of plan.inputs.entries()) derive(seed, input.entry.branch, input.entry.index, (_, key) => tx.signIdx(key, i));
  tx.finalize();
  if (tx.fee < BigInt(tx.vsize * plan.feeRate) || tx.fee > BigInt(tx.vsize * plan.feeRate + 100 * plan.feeRate + 545)) throw new Error('Final transaction fee is outside the reviewed bounds.');
  return { hex: hex(tx.extract()), id: tx.id, vsize: tx.vsize };
}
