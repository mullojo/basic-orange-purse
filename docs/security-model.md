# Security model

Phase 1 uses one privately generated 256-bit BIP32 seed and one local Bitcoin
signer. The app derives native SegWit keys at
`m/84'/1'/0'/branch/index` with branch 0 for receiving and branch 1 for
change. It shares addresses with the chain service and keeps private keys,
public derivation material, and wallet state local.

## Local storage and access

The versioned Testnet4 vault encrypts wallet state using a separate random
256-bit key and XChaCha20-Poly1305. A local WebAuthn PRF assertion derives a
wrap key with HKDF-SHA512. A separate Argon2id recovery envelope with a random
salt uses a fixed 64 MiB, three-pass, single-lane profile. Either envelope
can unlock the vault. Backups contain the recovery envelope and encrypted
state. The browser stores one purse per origin and browser profile. The
local credential reference and passkey envelope stay out of the export.
A recovery passphrase can replace a lost passkey when that local vault
still exists. Protect the backup with a strong unique passphrase. Treat
old copies as sensitive even after taking new backups.

## Chain data and spending

The browser validates input values and scripts against transaction IDs and
locally derived keys, but relies on a single external service for chain
history, confirmation, and availability. Inconsistent data blocks planning.
A dishonest service may give a consistent but incomplete view of the chain.
There is also a race between final inspection and broadcast. New deposits can
arrive at any old address.

Retirement is durable before signing and broadcast. It is conservative and
can persist even when a transaction never reached the network. A Web Lock
serializes app operation within one origin. Separate devices using the same
seed can conflict. Use a single active copy. An optional transfer to a fresh
purse is available when changing keys or when local address records are missing.

## Recovery and discovery

The recovery card records when the browser requested a download and when
a selected file last passed a local check or completed restore. A local
check authenticates the file and verifies it belongs to this purse. It also
compares the saved address counters and retirement records and can report
when local records are newer. The browser stores the progress dates and
address counts for the last export and check. When either branch reaches
the edge of Quick restore coverage, the app suggests a newer export.
A new reservation or retirement leaves the checked status in place.
Check cloud access separately and use Restore backup for chain discovery
and passkey setup on another device.

Save the app-encrypted file in a private iCloud Drive or Dropbox folder,
or on an encrypted backup drive. Keep the unique recovery passphrase in
a separate protected place, such as Apple Passwords, Proton Pass, or
1Password. Choose storage you can access after losing the device, and
avoid keeping both recovery items in the same account where practical.

A file restore needs an empty local vault, the recovery passphrase, a
reachable Testnet4 API, and a PRF-capable passkey for enrollment. Restore
authenticates and validates the wallet state before saving it. Quick restore
checks every recorded address plus 10 more on each branch, up to the supported
cap. Full scan checks every supported index (0–249) on both branches and can
also run from a purse that was restored with Quick restore. Either mode queries
address history for every candidate and validates the coin list for addresses
with observed activity. Restore spaces requests at least 1.5 seconds apart
and slows down after transient errors. Full scan takes at least 12 minutes.
If the service remains unavailable after retrying, restore stops before
saving the purse.

New exports are optional for preserving local records the chain cannot
reconstruct, such as unpaid addresses shared after the last export or keys
retired locally after an unsuccessful broadcast. If a payment arrives after
restore at an address absent from the saved records and the initial scan,
another full restore can discover it. A Quick restore can miss funds beyond
its selected range. Check your expected balance and use Full scan if needed
before sweeping.

Before resuming normal use, review the balance and shared addresses and
confirm the restored purse. A newer backup can preserve unpaid addresses and
local retirements that chain discovery cannot reconstruct. If those records
are missing, Security offers an optional transfer to a fresh purse. This
transfer sends all observed funds minus the fee to one external destination
without change and requires 1–100 confirmed coins and no observed pending coins.

## Unlocked session

An unlocked session retains the decrypted seed in browser memory. It locks
after five minutes of inactivity between actions. JavaScript cleanup is
best effort. Passkeys and local bundling reduce exposure but a compromised
browser, extension, or served build can still access an unlocked purse.
Serve from a dedicated trusted origin and keep backups outside the server root.

The [Phase 1 demo](phase-1.md) documents the at-rest security benefit and
the remaining spending-time exposure.


The installed web app uses the same Testnet4 API as the browser wallet.
During the two-minute receive watch, the app checks the newly reserved
address while the page is active. Recent activity is derived from the
service's address histories and remains in memory until lock. The service
worker caches only the static offline message. Wallet JavaScript, vault
data, and API responses are outside its cache.
