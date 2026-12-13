# Phase 1 · Testnet4 quantum resilience

The Lab's first phase uses current Bitcoin rules to reduce how long funded
keys remain exposed. Basic Orange Purse exercises this with one local signer
and BIP84 receive and change branches. A fresh P2WPKH output commits to a
public-key hash. Spending reveals the full public key in the witness, from
the moment the signed transaction is shared. This reduces long-lived
exposure while keeping the spending-time risk of classical signatures.
[Bitcoin Core's SegWit guide](https://bitcoincore.org/en/segwit_wallet_dev/)

| Milestone | Observable target | Evidence |
| --- | --- | --- |
| Fresh receive and change | Each request reserves a new address. Change derives on branch 1. Durable state survives reload. | Derivation and vault checks. Live demonstration below. |
| Whole-key spending | A payment drains every currently observed coin under each selected key. Groups containing pending coins are skipped. | Signed two-input fixture and sibling rejection test. |
| Retirement and late payments | Persist retirement before broadcast. Amounts sent back to retired keys appear in the exposed balance after refresh. | Live demonstration below. |
| Safe access and recovery | Authenticate before writing local state. Check both branches. Review the restored purse before resuming use or moving funds to new keys. | Recovery and sweep tests. Live passkey and discovery demonstration below. |
| Transaction and dependency integrity | Verify previous transaction IDs, output amounts and scripts. Check the signed fee. Load a local bundle. | Synthetic signing tests and local build. |

For the demo, record observed sats with no known exposure, sats tied to
exposed or retired keys, the number of keys and inputs in the reviewed
transaction, and the signed transaction ID. Mark the history unknown if the
service could not supply a consistent view. These are measurements of the
wallet's observed exposure. They do not measure attack probability or
detect off-chain public-key disclosure.

## Live Testnet4 demonstration

1. Create a disposable purse with a PRF-capable passkey. Reserve an address
   and export an encrypted backup. Fund the address twice with test sats
   and wait for both deposits to confirm. This is intentional reuse for
   the demonstration. Refresh and record the no-known-exposure balance.
2. Review a payment that one deposit could cover, leaving enough for
   change. For example, confirm two 10,000-sat deposits, then review a
   5,000-sat payment at 2 sat/vB. Use a destination controlled by a
   separate Testnet4 purse. Choose **Review payment**.
   Confirm the review selects two inputs and reveals one key. Check the
   fresh change address and fee before approving with the passkey.
3. Open the accepted transaction by its ID in the Testnet4 explorer.
   Verify both inputs and the fresh change output. After refresh the old
   receive address should be retired, with no observed balance left.
4. Send another small Testnet4 deposit to that same retired address.
   Refresh and confirm it appears in the exposed balance. Reserve a new
   receive address and verify it differs from the retired one.
5. Wait for the change output and late deposit to confirm. Use the backup
   from step 1 to verify that restore can find funds at later addresses.
   In a separate browser profile with an empty purse, try restoring with
   an incorrect passphrase. Verify that the app still offers to create or
   restore a purse. Retry with the correct passphrase and Quick restore.
   Enroll a passkey after discovery. Under **Security**, run Full scan
   and confirm that the progress indicator reaches all 500 addresses.
6. Verify the restored receive and change balances, and choose **Everything
   looks right**. To exercise the optional transfer, open **Security → Move
   all funds** and enter a fresh destination address. Review the transfer and check
   that it consumes the observed confirmed funds and creates no change.
   Keep only one active copy when spending. Confirm that the old backup
   rediscovered the change address and the late deposit.

Use test sats throughout. Record browser and passkey provider, commit, date,
transaction IDs, and actual results beside the expected results. Do not
publish private backup material.

## Next Lab milestones

Evaluate a versioned single-signature P2WSH profile with a 256-bit script
commitment and measure fee and recovery tradeoffs. Keep script, derivation,
and vault profiles explicit as the design grows. The wider Lab explores
independent signers, delayed recovery paths and Satellite monitoring for
Bitcoin, and post-quantum authorization for Orange Grid. These are separate
from this 1-of-1 demonstration. Native post-quantum Bitcoin spending
depends on Bitcoin consensus support. [BIP360](https://bips.dev/360/)
