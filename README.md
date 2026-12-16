# 🍊 Basic Orange Purse

**A quantum-resilient Bitcoin purse design for Testnet4.**

Phase 1 puts the Purse Lab research into a browser wallet you can try today.
It keeps one signing root on your device and uses native SegWit to conceal
fresh public keys while funds are held. When you spend, the purse shows which
keys will become public and tries to move every coin they control together.

**Phase 1 · Local 1-of-1 · Testnet4 only**

### [Try Basic Orange Purse in your browser ↗](https://mullojo.github.io/basic-orange-purse/)

Open the hosted wallet, create a purse with a WebAuthn PRF-capable passkey,
and reserve a receive address for **Testnet4 bitcoin**. The link becomes
available after the first GitHub Pages deployment.

### [Read the wallet documentation ↗](https://mullojo.github.io/basic-orange-purse/docs/)

Explore how the purse derives keys, sends and receives test sats, restores
backups, and updates as a PWA. Each guide links highlighted excerpts to the
source, and the method reference maps the core code.

[Run locally](#run-the-purse) ·
[Follow the Testnet4 demo](docs/phase-1.md#live-testnet4-demonstration) ·
[Read the security model](docs/security-model.md) ·
[Explore Purse Lab](https://mullojo.github.io/orange-purse/publications/)

### [See the mobile screenshot gallery ↗](https://mullojo.github.io/basic-orange-purse/docs/gallery/)

<a href="docs/images/mobile/01-create.png"><img src="docs/images/mobile/01-create.png" width="220" alt="Create a Testnet4 purse"></a>
<a href="docs/images/mobile/10-confirmed-home.png"><img src="docs/images/mobile/10-confirmed-home.png" width="220" alt="Home showing 55,555 confirmed test sats"></a>
<a href="docs/images/mobile/11-backup-checked.png"><img src="docs/images/mobile/11-backup-checked.png" width="220" alt="Encrypted backup successfully checked"></a>

## The two-deposit test

Suppose two deposits arrive at the same address. Spending either one reveals
the public key that controls both. If you spend only the first coin, the
second stays behind under that now-public key.

Basic Orange Purse groups those coins by signing key. Its review shows both
inputs and the one key they will reveal. Unused value goes to a fresh change
key. If someone later pays the old address, the purse still finds the funds
and counts them under **Exposed or retired keys**.

## Phase 1 resilience features

| Feature | What it does |
| --- | --- |
| **Public-key concealment at rest** | Fresh BIP84 native SegWit outputs publish a public-key hash. The full public key appears in the spending witness. |
| **Fresh receive addresses** | Reserve each address durably before displaying it. Once the app sees activity on the displayed address, it stops offering it as the current receive request. |
| **Fresh change on a separate branch** | Send leftover value to a new change key and save the reservation before signing. |
| **Exposure-aware coin selection** | Prefer already-exposed eligible groups. Select all observed unspent outputs under each selected key, skip groups with pending coins, and recheck selected groups before signing. |
| **Durable retirement** | Record retirement before signing and broadcasting, so a failed or uncertain broadcast does not reset the key's status. Keep watching retired addresses for late deposits. |
| **Exposure you can see** | Show sats with *no known exposure*, sats under *exposed or retired keys*, and *unknown* when history is inconsistent or unavailable. Show the number of inputs, signing keys, and previously concealed keys before approval. |
| **Local key custody** | Derive keys from one 256-bit random seed in the browser. Chain queries use addresses. Seeds and extended public keys stay local. |
| **Passkey access and encrypted recovery** | Wrap the random vault key with WebAuthn PRF and HKDF-SHA512 for local access, or Argon2id for portable recovery. Encrypt vault contents with XChaCha20-Poly1305. Require a fresh passkey assertion for signing. |
| **Restore and review** | Authenticate backups, rediscover addresses on both branches, and review the restored balance and address list before resuming use. Security offers a full scan and an optional transfer to a fresh purse. |
| **Transaction and browser safeguards** | Validate Testnet4 destinations, verify previous transaction IDs and input scripts and amounts, and check the signed fee. Serve a local bundle from locked dependencies under a restrictive content security policy. |

> **Phase 1 reduces long-lived public-key exposure.** A shared or broadcast
> spend still reveals a classical signing key. The exposure view depends on
> the Testnet4 service and cannot see off-chain disclosure. The purse remains
> an experimental 1-of-1 wallet for test sats.

## Run the purse

Use Node.js 24 (the CI version), pnpm 11.25.0, and a browser with Web Locks
and a WebAuthn PRF-capable passkey provider. The minimum Node.js version
for the pinned pnpm is 22.13.

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm run check
node scripts/stage-pages.mjs
python3 -m http.server 4173 --bind localhost --directory _site
```

Open [localhost:4173](http://localhost:4173) and use one tab per origin.
The hosted site and each localhost origin have separate browser storage.
To move test funds to the hosted wallet, either send them to a fresh hosted
receive address or restore an encrypted backup into an empty hosted purse
and enroll a passkey for that host. Check the restored balance and address
list before choosing which copy to keep active.
Use a separate browser profile to demonstrate recovery into an empty purse.
Phase 1 uses its own database and `.phase1-purse.json` backups. Earlier
proof-of-concept exports require the corresponding historical version.
Keep recovery files outside the served directory.

### Install on your device

Open the hosted wallet over HTTPS. Look for **Install** in a supported
browser, or use Safari’s **Share → Add to Home Screen** on iPhone. Open your
existing purse in the installed app before relying on it. Browser profiles
and some installed web apps can have separate storage. Keep your checked
backup handy. Testnet4 balances, activity, and sending require a connection.

### Use the purse

1. **Create and unlock.** Set a unique recovery passphrase of at least 16
   characters and enroll a passkey. The passkey opens the local purse and
   approves signing. Keep the recovery passphrase separately.
2. **Receive.** Open **Receive**, reserve a fresh address, then scan the QR
   code or copy the address. Use Testnet4 sats and one address per receive
   request. The purse watches the new address for two minutes while the app
   is open. A detected deposit shows **Pending** or **Confirmed** and links
   to the Testnet4 explorer. After the watch ends, use **Refresh**.
3. **Send.** Choose **One recipient** for one destination or **Multiple recipients** for up to
   20 lines in `address, sats` format. Use a native
   SegWit destination on Testnet4, at least 546 sats per recipient, and a
   fee rate from 1 to 100 sat/vB. Review the recipient, fee, inputs, and
   change before approving with your passkey.
4. **Back up and recover.** The home screen shows your next backup step.
   Save the encrypted file somewhere private you can reach from another
   device and keep the recovery passphrase separately in a password manager.
   Use **Check a saved backup** to verify the file and passphrase locally.
   Your backup stays checked as you generate addresses. The purse suggests
   a newer export when either branch uses its 10-address Quick restore buffer.
   In an empty browser profile, **Quick restore** checks the saved range plus
   10 addresses per branch. If the balance looks incomplete, run **Full scan**
   under **Security** to check all 250 receive and 250 change addresses.
   Choose **Everything looks right** after checking your balance and shared
   addresses. To switch to new keys, use **Security → Move all funds**.
   [Recovery limits](docs/security-model.md#recovery-and-discovery)

**Recent activity** shows the net sats received or spent per transaction,
including any network fee in the amount spent. Tap a row to open its
Testnet4 explorer page. The list uses recent history from each known address
and groups matching transactions into one row. Refresh to check for new
confirmations or deposits after the receive watcher stops.

## Testnet4 progress

- **Verified locally** — A synthetic signed transaction drains two deposits
  under one key, reveals that key in both witnesses, and sends change to a
  fresh address. Automated tests also cover altered input amounts, pending
  siblings, recovery sweeps, and backup authentication. The local browser
  bundle builds and the setup screen loads.
- **Live Testnet4 milestone** — Enroll a real PRF passkey, fund the same address
  twice, verify the spend and change, send a late deposit, and recover from
  an older backup. The [demo checklist](docs/phase-1.md#live-testnet4-demonstration)
  describes the evidence to record. A funded end-to-end run is pending.

## Orange Purse evolution

The [Quantum Purse Plan](https://mullojo.github.io/orange-purse/publications/posts/quantum-purse-plan/)
defines four stages by the protections each design can demonstrate. The Q-levels
describe security capabilities. The app's release version is tracked separately.

| Stage | Direction | Progress |
| --- | --- | --- |
| **Q1 · Basic Orange Purse** | Reduce long-lived key exposure under existing Bitcoin rules. | **Testnet4 prototype.** BIP84 fresh receive and change, exposure-aware sending, retirement tracking, and encrypted recovery are implemented. Complete the funded restore-and-spend demo and validate transactions and fees against Bitcoin Core. P2WSH, hardened key derivation, PSBT, and regtest/signet integration remain roadmap items. |
| **Q2 · Orange Purse + Satellite** | Add an independent signer, recovery and monitoring, and post-quantum protection for browser-to-Satellite pairing and authorization. | **Planned.** Prove recovery and isolation between signers. Bitcoin spending still follows classical consensus rules. |
| **Q3 · Orange Purse PQ3** | Demonstrate consensus-enforced post-quantum spending on an experimental Bitcoin network. | **Research.** Prove that upgraded nodes reject spends missing the required post-quantum authorization, including fallback paths. |
| **Q4 · Orange Purse PQ4 + Orange Grid** | Extend post-quantum protections across spending, recovery, communication, and Grid settlement and exit. | **Long-term target.** Requires end-to-end validation and independent review. Bitcoin mainnet use depends on consensus support. |

The earlier [Bitcoin Resilience assessment](https://mullojo.github.io/orange-purse/publications/posts/assess-bitcoin-resilience/),
[Quantum Ready Bitcoin Roadmap](https://mullojo.github.io/orange-purse/publications/posts/quantum-ready-bitcoin-roadmap/),
and [Hybrid Post-Quantum Cryptography](https://mullojo.github.io/orange-purse/publications/posts/hybrid-post-quantum-cryptography/)
provide the background for the current prototype.

## Human Value Blocks

**15 VBs ≈ 15 human hours · $1,500 of contributed value** through
December 12, 2026. The latest provisional entry adds **2 VBs / $200**
for GitHub Pages publishing, Testnet4 testing, and direction on the
installable wallet, activity feed, and backup and recovery experience.
[Human Value Blocks ledger](docs/HUMAN_VALUE_BLOCKS.md)

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) ·
[Third-party dependencies](THIRD_PARTY.md) · [MIT license](LICENSE)
