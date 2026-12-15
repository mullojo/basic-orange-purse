import { createApp, nextTick, reactive, ref } from 'vue';
import {
  ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, CircleAlert, CircleCheck, Copy, Download,
  ExternalLink, Info, KeyRound, LockKeyhole, Plus, RefreshCw, ShieldAlert, ShieldCheck, Upload, Wallet
} from '@lucide/vue';
import QRCode from 'qrcode';
import { summarizeActivity } from './activity.js';
import { render } from 'purse-template';
import { backupStatus, checkCoverage, quickRestoreBuffer } from './backup-status.js';
import {
  PROFILE, MAX_ADDRESSES, MAX_SATS, QUICK_RESTORE_LOOKAHEAD, buildTransaction, bytes, decryptWallet, discoverWallet, encryptWallet,
  entriesFor, entryFor, newWallet, open, outpoint, passkeyKey, planPayment, random,
  recipientFor, reserve, restoreBackup, seal, sweepPayment, wrapRecovery
} from './wallet.js';

const EXPLORER = 'https://mempool.space/testnet4';
const API = EXPLORER + '/api';
const txUrl = id => EXPLORER + '/tx/' + id;
const WATCH_DURATION = 120_000;
const WATCH_INTERVAL = 8_000;
const $ = id => document.getElementById(id);
const hex = array => Array.from(array, b => b.toString(16).padStart(2, '0')).join('');
const fmt = n => n.toLocaleString();
const sats = n => fmt(n) + ' sats';
const ui = reactive({
  ready: false, hasWallet: false, open: false, busy: false,
  setup: 'create', screen: 'home', sendMode: 'single', message: '', messageScreen: null, messageTone: 'info',
  address: '', addressCopied: false, qr: false, total: null, concealed: null, exposed: null, history: [], review: null, backupStatus: 'new', checkedAt: null, exportedAt: null,
  activity: [], activityError: false, activityLimit: 6, restoreScanned: null, restoreTotal: 0,
  addressCounts: [0, 0], backupBuffer: null, backupRecords: null, restorePending: false,
  watching: false, paymentDetected: null, watchError: false, lastBroadcast: null
});
const reviewEl = ref(null);
const modes = [{ id: 'single', label: 'One recipient' }, { id: 'batch', label: 'Multiple recipients' }];
function status(message, tone = 'info', screen = null) {
  ui.messageScreen = screen;
  ui.message = message;
  ui.messageTone = tone;
}
let db, record, session, plan, lockTimer, lease;
let snapshot = null;
let receiveWatch;
function clearPlan() {
  plan = null;
  ui.review = null;
}
function clearAddress() {
  ui.address = '';
  ui.addressCopied = false;
  ui.qr = false;
  const canvas = $('receive-qr');
  canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
}
async function navigate(screen, sendMode = 'single') {
  if (ui.busy || !ui.open || (ui.restorePending && (screen === 'receive' || (screen === 'send' && sendMode !== 'sweep')))) return;
  clearPlan();
  if (ui.screen === 'backup' && screen !== 'backup') $('check-backup').reset();
  if (ui.messageScreen === 'backup' || ui.messageScreen === 'activity') status('');
  ui.screen = screen;
  if (screen === 'send') {
    $('send').reset();
    ui.sendMode = sendMode;
  }
  await nextTick();
  if (screen === 'backup') {
    $('backup-guide').open = ui.backupStatus !== 'checked' || (ui.backupBuffer !== null && ui.backupBuffer <= 0);
    $('check-backup-panel').open = ui.backupStatus === 'exported';
  }
  const title = $(screen === 'home' ? 'balance-title' : screen + '-title');
  title?.setAttribute('tabindex', '-1');
  title?.focus();
}
async function changeMode(mode) {
  if (ui.busy || ui.restorePending || ui.sendMode === mode) return;
  clearPlan();
  $('send').reset();
  ui.sendMode = mode;
  await nextTick();
  ($('send').elements.address || $('send').elements.recipients)?.focus();
}
function updateBackupStatus() {
  const progress = record?.backupProgress ?? {};
  ui.backupStatus = backupStatus(progress);
  ui.checkedAt = progress.checked?.at ?? null;
  ui.exportedAt = progress.exported?.at ?? null;
  ui.addressCounts = session?.wallet.next ?? [0, 0];
  ui.backupBuffer = session ? quickRestoreBuffer(progress, ui.addressCounts) : null;
  const latest = (progress.exported?.at ?? 0) > (progress.checked?.at ?? 0) ? progress.exported : progress.checked;
  ui.backupRecords = session && latest?.next ? {
    total: latest.next[0] + latest.next[1],
    retired: latest.retired ?? null,
    added: ui.addressCounts.reduce((sum, count, branch) => sum + Math.max(0, count - latest.next[branch]), 0),
    label: latest === progress.exported ? 'Last export requested' : 'Last checked file'
  } : null;
}
const dateLabel = timestamp => new Date(timestamp).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

async function rememberBackup(kind, wallet = session.wallet) {
  const saved = { at: Date.now(), next: [...wallet.next], retired: wallet.retired.length };
  const updated = { ...record, backupProgress: { ...record.backupProgress, [kind]: saved } };
  await access('readwrite', updated);
  record = updated;
  updateBackupStatus();
}

async function readBackup(file) {
  if (!file?.size || file.size > 200000) throw new Error('Choose a Phase 1 backup file under 200 KB.');
  try { return JSON.parse(await file.text()); }
  catch { throw new Error('This file is not a readable purse backup.'); }
}

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(PROFILE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('vault');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function access(mode, value) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('vault', mode);
    const store = transaction.objectStore('vault');
    const request = mode === 'readonly' ? store.get('local') : store.put(value, 'local');
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? new Error('Vault update aborted.'));
  });
}
async function saveWallet(wallet, key = session.key) {
  const updated = { ...record, vault: encryptWallet(key, wallet) };
  await access('readwrite', updated);
  record = updated;
  session.wallet = wallet;
  updateBackupStatus();
}
function show() {
  ui.ready = true;
  ui.hasWallet = Boolean(record);
  ui.open = Boolean(session);
  ui.restorePending = Boolean(session?.wallet.recovered) && record?.restoreConfirmed !== true;
  ui.screen = 'home';
  ui.sendMode = 'single';
  updateBackupStatus();
}
function lock() {
  session?.key.fill(0);
  session = null;
  stopReceiveWatch();
  ui.paymentDetected = null;
  ui.watchError = false;
  ui.lastBroadcast = null;
  ui.activity = [];
  ui.activityError = false;
  ui.activityLimit = 6;
  snapshot = null;
  clearTimeout(lockTimer);
  clearAddress();
  draw([]);
  $('send').reset();
  $('check-backup').reset();
  $('check-backup-panel').open = false;
  clearPlan();
  show();
  status('Purse locked.');
}
function scheduleLock() {
  clearTimeout(lockTimer);
  if (session) lockTimer = setTimeout(() => { if (ui.busy) scheduleLock(); else lock(); }, 300_000);
}
function run(fn) {
  return async event => {
    event.preventDefault();
    if (ui.busy || !lease || !ui.ready) return;
    ui.busy = true;
    const data = event.type === 'submit' ? new FormData(event.currentTarget) : null;
    try { await fn(event, data); }
    catch (error) { status(error?.message || 'The operation could not be completed.', 'error', ui.screen === 'backup' ? 'backup' : null); }
    finally {
      ui.busy = false;
      scheduleLock();
    }
  };
}

async function assertion(id, salt) {
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge: random(32),
      allowCredentials: [{ id: bytes(id), type: 'public-key' }],
      userVerification: 'required', timeout: 60_000,
      extensions: { prf: { eval: { first: salt } } }
    }
  });
  const output = credential?.getClientExtensionResults().prf?.results?.first;
  if (!output || output.byteLength !== 32) throw new Error('This passkey provider did not return PRF data.');
  const prf = new Uint8Array(output);
  try { return passkeyKey(prf, salt); }
  finally { prf.fill(0); }
}
async function enroll(key) {
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: random(32), rp: { name: 'Basic Orange Purse' },
      user: { id: random(32), name: 'testnet4-purse', displayName: 'Testnet4 purse' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' },
      timeout: 60_000, extensions: { prf: {} }
    }
  });
  if (!credential) throw new Error('Passkey setup was cancelled.');
  const id = hex(new Uint8Array(credential.rawId));
  const salt = random(32);
  const wrappingKey = await assertion(id, salt);
  try { return { id, salt: hex(salt), box: seal(wrappingKey, key) }; }
  finally { wrappingKey.fill(0); }
}
async function passkeyUnlock() {
  const envelope = record.passkey;
  const wrappingKey = await assertion(envelope.id, bytes(envelope.salt, 32));
  try { return open(wrappingKey, envelope.box); }
  finally { wrappingKey.fill(0); }
}
async function initializeWallet(wallet, key, recovery, { existing, restoredGroups, restoredFrom } = {}) {
  const passkey = await enroll(key);
  const updated = { ...existing, profile: PROFILE, vault: encryptWallet(key, wallet), recovery, passkey };
  if (restoredGroups) {
    updated.backupProgress = { checked: { at: Date.now(), next: restoredFrom.next, retired: restoredFrom.retired.length } };
  }
  await access('readwrite', updated);
  record = updated;
  session = { wallet, key };
  show();
  if (restoredGroups) {
    snapshot = restoredGroups;
    draw(snapshot);
    await loadActivity(snapshot);
  } else {
    await refresh();
  }
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function request(path, asText = false, options = {}) {
  const response = await fetch(API + path, { ...options, cache: 'no-store', signal: options.signal ?? AbortSignal.timeout(15_000) });
  if (response.status === 429) {
    throw Object.assign(new Error('Testnet4 is limiting requests. Wait a few minutes and try again.'), { status: 429 });
  }
  if (!response.ok) throw Object.assign(new Error(`Testnet4 service returned HTTP ${response.status}.`), { status: response.status });
  return asText ? response.text() : response.json();
}

async function inspect(entry, retired, discoveryRequest) {
  const path = '/address/' + entry.address;
  const [meta, initialCoins] = discoveryRequest
    ? [await discoveryRequest(path), null]
    : await Promise.all([request(path), request(path + '/utxo')]);
  const stats = [meta.chain_stats, meta.mempool_stats];
  const fields = ['tx_count', 'spent_txo_count', 'funded_txo_count', 'funded_txo_sum', 'spent_txo_sum'];
  const valid = stats.every(s => fields.every(k => Number.isSafeInteger(s?.[k]) && s[k] >= 0));
  if (!valid) throw new Error('Testnet4 history is incomplete or inconsistent. Refresh and try again.');
  const hasHistory = stats.some(s => fields.some(k => s[k] > 0));
  const coins = discoveryRequest ? (hasHistory ? await discoveryRequest(path + '/utxo') : []) : initialCoins;
  if (!Array.isArray(coins) || coins.length > 500) throw new Error('Unexpected coin list.');
  const unique = new Set();
  const checked = coins.map(c => {
    if (!/^[a-f0-9]{64}$/.test(c.txid) || !Number.isSafeInteger(c.vout) || c.vout < 0 || c.vout > 0xffffffff ||
      !Number.isSafeInteger(c.value) || c.value < 1 || c.value > MAX_SATS || typeof c.status?.confirmed !== 'boolean') throw new Error('Invalid Testnet4 coin data.');
    const coin = { txid: c.txid, vout: c.vout, sats: c.value, confirmed: c.status.confirmed };
    if (unique.has(outpoint(coin))) throw new Error('Duplicate outpoint.');
    unique.add(outpoint(coin));
    return coin;
  });
  const consistent = stats.reduce((n, s) => n + s.funded_txo_count - s.spent_txo_count, 0) === checked.length &&
    stats.reduce((n, s) => n + s.funded_txo_sum - s.spent_txo_sum, 0) === checked.reduce((n, c) => n + c.sats, 0);
  if (!consistent) throw new Error('Testnet4 history is incomplete or inconsistent. Refresh and try again.');
  return {
    entry, coins: checked,
    used: stats.some(s => s.tx_count > 0) || checked.length > 0,
    exposure: retired || stats.some(s => s.spent_txo_count > 0) ? 'exposed' : 'concealed'
  };
}

async function scan(entries, retired) {
  const groups = [];
  for (let i = 0; i < entries.length; i += 6) {
    groups.push(...await Promise.all(entries.slice(i, i + 6).map(entry => inspect(entry, retired.has(entry.address)))));
  }
  return groups;
}

async function scanForRestore(entries, retired, onProgress) {
  const groups = [];
  let interval = 1500;
  let lastStarted = Date.now() - interval;

  // Serialize both address and coin requests through the same pacing and cooldown.
  async function discoveryRequest(path) {
    for (const cooldown of [20_000, 60_000, null]) {
      await wait(Math.max(0, lastStarted + interval - Date.now()));
      lastStarted = Date.now();
      try { return await request(path); }
      catch (error) {
        // A 429 without CORS headers surfaces as a TypeError in the browser.
        const blocked = error instanceof TypeError || error.status === 429;
        const retryable = blocked || error.name === 'TimeoutError' || [500, 502, 503, 504].includes(error.status);
        if (!retryable) throw error;
        if (cooldown === null) {
          throw new Error('Mempool.space is limiting requests or unavailable. Wait a few minutes and try again.');
        }
        interval = Math.min(interval * 2, 6000);
        status('Waiting for mempool.space before continuing the scan…');
        await wait(cooldown);
        status('Checking receive and change addresses on Testnet4…');
      }
    }
  }

  try {
    for (const entry of entries) {
      groups.push(await inspect(entry, retired.has(entry.address), discoveryRequest));
      onProgress(groups.length);
    }
  } catch (error) {
    throw new Error(`Restore stopped after checking ${groups.length} of ${entries.length} addresses. ${error.message}`);
  }
  return groups;
}
function draw(groups) {
  const totals = { concealed: 0, exposed: 0 };
  for (const group of groups) totals[group.exposure] += group.coins.reduce((sum, coin) => sum + coin.sats, 0);
  ui.concealed = snapshot ? totals.concealed : null;
  ui.exposed = snapshot ? totals.exposed : null;
  ui.total = snapshot ? totals.concealed + totals.exposed : null;
  ui.history = groups.map(({ entry, exposure }) => ({ ...entry, exposure }));
}
async function loadActivity(groups) {
  const addresses = new Set(groups.map(group => group.entry.address));
  const used = groups.filter(group => group.used);
  const pages = [];
  let failed = false;
  for (let i = 0; i < used.length; i += 6) {
    const results = await Promise.allSettled(used.slice(i, i + 6).map(async ({ entry }) => {
      const txs = await request('/address/' + entry.address + '/txs');
      if (!Array.isArray(txs) || txs.length > 100) throw new Error('Unexpected transaction list.');
      // Validate each address response independently so one failure stays local.
      summarizeActivity(txs, addresses);
      return txs;
    }));
    for (const result of results) {
      if (result.status === 'fulfilled') pages.push(...result.value);
      else failed = true;
    }
  }
  ui.activity = summarizeActivity(pages, addresses);
  ui.activityError = failed;
}

function stopReceiveWatch() {
  clearTimeout(receiveWatch?.timer);
  clearTimeout(receiveWatch?.deadline);
  receiveWatch?.controller.abort();
  receiveWatch = null;
  ui.watching = false;
}

function watchReceive(entry) {
  stopReceiveWatch();
  const watch = { end: Date.now() + WATCH_DURATION, controller: new AbortController() };
  receiveWatch = watch;
  watch.deadline = setTimeout(stopReceiveWatch, WATCH_DURATION);
  ui.watching = true;
  ui.watchError = false;
  ui.paymentDetected = null;
  const poll = async () => {
    if (receiveWatch !== watch) return;
    if (Date.now() >= watch.end) return stopReceiveWatch();
    if (!ui.busy && !document.hidden) {
      try {
        const signal = AbortSignal.any([watch.controller.signal, AbortSignal.timeout(Math.min(15_000, watch.end - Date.now()))]);
        const txs = await request('/address/' + entry.address + '/txs', false, { signal });
        if (receiveWatch !== watch) return;
        if (!Array.isArray(txs) || txs.length > 100) throw new Error('Unexpected transaction list.');
        const rows = summarizeActivity(txs, new Set([entry.address]));
        const deposit = rows.find(row => row.change > 0);
        ui.watchError = false;
        if (!ui.busy && (deposit?.id !== ui.paymentDetected?.id || deposit?.confirmed !== ui.paymentDetected?.confirmed)) {
          ui.paymentDetected = deposit ?? null;
          if (deposit && ui.address === entry.address) clearAddress();
          ui.busy = true;
          try { await refresh({ quiet: true }); }
          finally { ui.busy = false; }
        }
      } catch {
        if (receiveWatch === watch && Date.now() < watch.end) ui.watchError = true;
      }
    }
    if (receiveWatch === watch) {
      if (Date.now() >= watch.end) stopReceiveWatch();
      else watch.timer = setTimeout(poll, Math.min(WATCH_INTERVAL, watch.end - Date.now()));
    }
  };
  watch.timer = setTimeout(poll, WATCH_INTERVAL);
}

async function refresh({ quiet = false, announce = false } = {}) {
  if (!quiet) status('');
  snapshot = null;
  draw([]);
  try {
    snapshot = await scan(entriesFor(session.wallet), new Set(session.wallet.retired));
    const updated = structuredClone(session.wallet);
    updated.retired = [...new Set([...updated.retired, ...snapshot.filter(group => group.exposure === 'exposed').map(group => group.entry.address)])];
    if (updated.retired.length !== session.wallet.retired.length) await saveWallet(updated);
    const displayed = snapshot.find(group => group.entry.address === ui.address);
    if (displayed?.used || displayed?.exposure === 'exposed') {
      clearAddress();
    }
    draw(snapshot);
    await loadActivity(snapshot);
    if (!quiet) {
      if (ui.activityError) status('Balance refreshed. Some activity could not be loaded.', 'info');
      else if (announce) status('Activity refreshed.', 'success', 'activity');
    }
  } catch (error) {
    snapshot = null;
    draw([]);
    ui.activity = [];
    ui.activityError = true;
    if (!quiet) status('Exposure unknown. ' + error.message, 'error');
  }
}
function drawReview(payment, groups, change) {
  const keys = new Set(payment.inputs.map(input => input.entry.address));
  const newlyExposed = groups.filter(g => keys.has(g.entry.address) && g.exposure === 'concealed').length;
  const lines = payment.recipients.map(r => `${sats(r.sats)} → ${r.address}`);
  lines.push(`Fee: ${sats(payment.fee)}. ${payment.inputs.length} inputs across ${keys.size} signing keys.`);
  lines.push(`${newlyExposed} previously concealed keys will be revealed. No known sibling coins are left by this plan.`);
  if (change) lines.push(`Fresh change: ${sats(payment.change)} → ${change.address}`);
  ui.review = lines;
  nextTick(() => reviewEl.value?.focus());
}

createApp({
  render,
  components: { ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, CircleAlert, CircleCheck, Copy,
    Download, ExternalLink, Info, KeyRound, LockKeyhole, Plus, RefreshCw, ShieldAlert,
    ShieldCheck, Upload, Wallet },
  setup: () => ({ ui, fmt, sats, navigate, changeMode, modes, reviewEl, dateLabel, txUrl,
    buildVersion: __PURSE_BUILD_VERSION__, quickLookahead: QUICK_RESTORE_LOOKAHEAD, fullRestoreTotal: 2 * MAX_ADDRESSES })
}).mount('#app');

$('create').addEventListener('submit', run(async (event, data) => {
  const form = event.currentTarget;
  if (data.get('passphrase') !== data.get('confirm')) throw new Error('Recovery passphrases differ.');
  form.reset();
  const key = random(32);
  try {
    status('Preparing the recovery vault and passkey…');
    await initializeWallet(newWallet(), key, await wrapRecovery(key, data.get('passphrase')));
  } finally { if (!session) key.fill(0); }
}));
$('restore').addEventListener('submit', run(async (event, data) => {
  const form = event.currentTarget;
  const file = data.get('file');
  const full = data.get('scan') === 'full';
  form.reset();
  const backup = await readBackup(file);
  status('Opening your encrypted backup…');
  const { key, wallet } = await restoreBackup(backup, data.get('passphrase'));
  try {
    status('Checking receive and change addresses on Testnet4…');
    ui.restoreScanned = 0;
    const restored = await discoverWallet(wallet, (entries, retired) => {
      ui.restoreTotal = entries.length;
      return scanForRestore(entries, retired, count => { ui.restoreScanned = count; });
    }, { full });
    ui.restoreScanned = null;
    status('Scan complete. Set up a passkey to finish restoring.');
    await initializeWallet(restored.wallet, key, backup.recovery, { restoredGroups: restored.groups, restoredFrom: wallet });
    if (snapshot) status('Backup restored.', 'success');
  } finally {
    ui.restoreScanned = null;
    if (!session) key.fill(0);
  }
}));
$('scan-restored').addEventListener('click', run(async () => {
  clearPlan();
  ui.restoreScanned = 0;
  ui.restoreTotal = 2 * MAX_ADDRESSES;
  status('Scanning all receive and change addresses on Testnet4…');
  try {
    const restored = await discoverWallet(session.wallet, (entries, retired) =>
      scanForRestore(entries, retired, count => { ui.restoreScanned = count; }));
    const wallet = { ...restored.wallet, recovered: session.wallet.recovered };
    const updated = { ...record, vault: encryptWallet(session.key, wallet) };
    await access('readwrite', updated);
    record = updated;
    session.wallet = wallet;
    updateBackupStatus();
    snapshot = restored.groups;
    draw(snapshot);
    await loadActivity(snapshot);
    status('Full scan complete.', 'success');
  } finally { ui.restoreScanned = null; }
}));
$('confirm-restore').addEventListener('click', run(async () => {
  if (!ui.restorePending || !snapshot) return;
  const updated = { ...record, restoreConfirmed: true };
  await access('readwrite', updated);
  record = updated;
  ui.restorePending = false;
  status('Your purse is ready to use.', 'success');
  await nextTick();
  $('home-receive').focus();
}));
$('recover-access').addEventListener('submit', run(async (event, data) => {
  const form = event.currentTarget, passphrase = data.get('passphrase');
  form.reset();
  const { key, wallet } = await restoreBackup(record, passphrase);
  try { await initializeWallet(wallet, key, record.recovery, { existing: record }); }
  finally { if (!session) key.fill(0); }
}));
$('unlock').addEventListener('click', run(async () => {
  const key = await passkeyUnlock();
  try { session = { wallet: decryptWallet(key, record.vault), key }; }
  catch (error) { key.fill(0); throw error; }
  show();
  await refresh();
}));
$('receive').addEventListener('click', run(async () => {
  clearPlan();
  if (ui.restorePending) return;
  if (session.wallet.next[0] >= MAX_ADDRESSES) throw new Error('This purse has no available receive addresses.');
  const wallet = structuredClone(session.wallet);
  const entry = reserve(wallet, 0);
  await saveWallet(wallet);
  clearAddress();
  ui.address = entry.address;
  watchReceive(entry);
  try {
    await QRCode.toCanvas($('receive-qr'), 'bitcoin:' + entry.address, {
      errorCorrectionLevel: 'M', margin: 4, scale: 6, color: { dark: '#311a16', light: '#ffffff' }
    });
    ui.qr = true;
    status('Fresh receive address ready.');
  } catch {
    status('QR code unavailable. You can still copy the fresh receive address.', 'error');
  }
}));
$('copy').addEventListener('click', run(async () => {
  ui.addressCopied = false;
  await navigator.clipboard.writeText(ui.address);
  ui.addressCopied = true;
  status('Receive address copied.', 'success');
}));
$('refresh').addEventListener('click', run(async () => { clearPlan(); await refresh({ announce: true }); }));
$('lock').addEventListener('click', run(lock));
$('cancel').addEventListener('click', run(clearPlan));
$('send').addEventListener('input', clearPlan);
$('backup').addEventListener('click', run(async () => {
  const { profile, vault, recovery } = record;
  const url = URL.createObjectURL(new Blob([JSON.stringify({ profile, vault, recovery }, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `orange-${Date.now()}.phase1-purse.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  try { await rememberBackup('exported'); }
  catch { return status('Download requested. This browser could not save the export date.', 'error', 'backup'); }
  status('Download requested. Save the file somewhere you can reach from another device.', 'info', 'backup');
}));
$('check-backup').addEventListener('submit', run(async (event, data) => {
  event.currentTarget.reset();
  status('Checking the file on this device…', 'info', 'backup');
  const backup = await readBackup(data.get('file'));
  let verified;
  try { verified = await restoreBackup(backup, data.get('passphrase')); }
  catch { throw new Error('Could not open this backup. Check the file and recovery passphrase.'); }
  try {
    const result = checkCoverage(verified.wallet, session.wallet);
    if (result === 'different') throw new Error('This backup belongs to a different purse.');
    await rememberBackup('checked', verified.wallet);
    $('check-backup-panel').open = false;
    status(result === 'older' ? 'This backup opens. Use Full scan to look beyond its Quick restore range, or export a newer copy to save your latest records.' : '', 'success', 'backup');
    await nextTick();
    $('backup-guide').open = false;
    $('backup-title').focus();
  } finally { verified.key.fill(0); }
}));
$('send').addEventListener('submit', run(async (_, data) => {
  clearPlan();
  const sweep = ui.sendMode === 'sweep';
  if (ui.restorePending && !sweep) return;
  const recipients = ui.sendMode === 'batch' && !sweep
    ? data.get('recipients').trim().split(/\r?\n/).filter(line => line.trim()).map(line => {
      const parts = line.split(',').map(part => part.trim());
      if (parts.length !== 2) throw new Error('Use one address and sat amount per line, separated by a comma.');
      return recipientFor(...parts);
    })
    : [recipientFor(data.get('address').trim(), sweep ? 546 : data.get('amount'))];
  const groups = await scan(entriesFor(session.wallet), new Set(session.wallet.retired));
  const own = new Set(groups.map(g => g.entry.address));
  if (recipients.some(r => own.has(r.address))) throw new Error('Use a different purse for recipients. This avoids paying back into a key being retired.');
  if (new Set(recipients.map(r => r.address)).size !== recipients.length) throw new Error('Combine duplicate recipients into one line.');
  const rate = Number(data.get('rate'));
  const payment = sweep ? sweepPayment(groups, recipients, rate) : planPayment(groups, recipients, rate);
  const change = payment.change ? entryFor(session.wallet.seed, 1, session.wallet.next[1]) : null;
  plan = { payment, change };
  drawReview(payment, groups, change);
  status('Review the recipients, fee and public key exposure before approving.');
}));
$('broadcast').addEventListener('click', run(async () => {
  if (!plan) return;
  const { payment, change } = plan;
  clearPlan();
  const key = await passkeyUnlock();
  try {
    if (key.length !== 32 || !key.every((byte, i) => byte === session.key[i])) throw new Error('Passkey did not open this purse.');
    const selected = new Map(payment.inputs.map(i => [i.entry.address, i.entry]));
    const groups = await scan([...selected.values()], new Set(session.wallet.retired));
    const current = new Map(groups.flatMap(g => g.coins.map(c => [outpoint(c), c])));
    if (current.size !== payment.inputs.length || payment.inputs.some(i => !current.get(outpoint(i))?.confirmed || current.get(outpoint(i)).sats !== i.sats || !groups.find(g => g.entry.address === i.entry.address)?.coins.some(c => outpoint(c) === outpoint(i)))) throw new Error('A selected key’s coin group changed. Review the transaction again.');
    const previous = new Map();
    let rawSize = 0;
    for (const txid of new Set(payment.inputs.map(input => input.txid))) {
      const raw = (await request('/tx/' + txid + '/hex', true)).trim();
      rawSize += raw.length;
      if (raw.length > 8000000 || rawSize > 16000000) throw new Error('Previous transactions exceed the lab size limit.');
      previous.set(txid, raw);
    }
    const wallet = structuredClone(session.wallet);
    if (change && reserve(wallet, 1).address !== change.address) throw new Error('Change reservation changed.');
    if (selected.has(ui.address)) {
      clearAddress();
    }
    wallet.retired = [...new Set([...wallet.retired, ...selected.keys()])];
    await saveWallet(wallet);
    snapshot = null;
    draw([]);
    const tx = buildTransaction(payment, payment.inputs.map(input => previous.get(input.txid)), wallet.seed, change);
    status(`Broadcasting ${tx.id} (${tx.vsize} vB)…`);
    try {
      const id = await request('/tx', true, { method: 'POST', body: tx.hex });
      if (id.trim() !== tx.id) throw new Error('Unexpected response.');
    } catch {
      throw new Error(`Broadcast outcome unknown for ${tx.id}. Check Testnet4 before retrying. Input keys remain retired.`);
    }
    ui.lastBroadcast = tx.id;
    $('send').reset();
    await refresh();
    status(`Testnet4 accepted ${tx.id}.${snapshot ? '' : ' Exposure is unknown until the next successful refresh.'}`, snapshot ? 'success' : 'info');
  } finally { key.fill(0); }
}));

async function start() {
  if (!isSecureContext || !window.PublicKeyCredential || !navigator.locks) throw new Error('Use localhost and a browser with Web Locks and a PRF-capable passkey provider.');
  await navigator.locks.request(PROFILE, { ifAvailable: true }, async held => {
    if (!held) throw new Error('Close the other purse tab, then reload.');
    lease = held;
    db = await openDB();
    record = await access('readonly');
    show();
    status(record ? 'Unlock your local purse.' : 'Create a Testnet4 purse or restore a Phase 1 backup.');
    await new Promise(() => {});
  });
}
start().catch(error => status(error.message, 'error'));

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(error => {
    console.warn('Could not register the wallet service worker.', error);
  });
}
