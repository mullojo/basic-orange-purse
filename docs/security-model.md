# Security model

Phase 1 uses one privately generated 256-bit BIP32 seed and one local Bitcoin
signer. The app derives native SegWit keys at
`m/84'/1'/0'/branch/index` with branch 0 for receiving and branch 1 for
change. It shares addresses with the chain service and keeps private keys,
public derivation material, and wallet state local.

The versioned Testnet4 vault encrypts wallet state using a separate random
256-bit key and XChaCha20-Poly1305. A local WebAuthn PRF assertion derives a
wrap key with HKDF-SHA512. A separate Argon2id recovery envelope with a random
salt uses a fixed 64 MiB, three-pass, single-lane profile. Either envelope
can unlock the vault. Backups contain the recovery envelope and encrypted
state. Passkey material stays local. Protect the backup with a strong unique
passphrase. Treat old copies as sensitive even after taking new backups.

The browser validates input values and scripts against transaction IDs and
locally derived keys, but relies on a single external service for chain
history, confirmation, and availability. Inconsistent data blocks planning.
A dishonest service may give a consistent but incomplete view of the chain.
There is also a race between final inspection and broadcast. New deposits can
arrive at any old address.

Retirement is durable before signing and broadcast. It is conservative and
can persist even when a transaction never reached the network. A Web Lock
serializes app operation within one origin. Separate devices using the same
seed can conflict. Use a single active copy and sweep recovered funds to a
fresh purse. Recovery scans with a 20-address gap and a 250-address limit per
branch. Keep a fresh backup to preserve all known issued indices. Discovery
outside that range requires additional tooling.

An unlocked session retains the decrypted seed in browser memory. It locks
after five minutes of inactivity between actions. JavaScript cleanup is
best effort. Passkeys and local bundling reduce exposure but a compromised
browser, extension, or served build can still access an unlocked purse.
Serve from a dedicated trusted origin and keep backups outside the server root.

The [Phase 1 demo](phase-1.md) documents the at-rest security benefit and
the remaining spending-time exposure.
