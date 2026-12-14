# Testing

Run `pnpm install --frozen-lockfile`, `pnpm run check`, and
`pnpm run build` from the repository root. GitHub Actions runs the same
test and build commands on Node.js 24.

| Check | Evidence |
| --- | --- |
| Two coins under one signing key | A synthetic signed transaction spends both outputs, includes a compressed public key in each witness, and checks the planned change amount and signed fee floor. |
| Invalid or incomplete inputs | Planning skips a key group with a pending coin, and an altered previous-output amount fails signing. |
| Recovery sweep | The signed fixture spends to one destination with no change. Mainnet destination validation fails. |
| Backup authentication | Encrypted state preserves receive and change reservations and retirement. Incorrect passphrases, mismatched profiles, and altered ciphertext fail. |
| Full restore discovery | A simulated scan finds funds near the end of both 250-address branches from an older backup and preserves saved retirement records. |

The automated tests do not contact Testnet4 or exercise browser passkeys.
Use the [Phase 1 Testnet4 demonstration](phase-1.md#live-testnet4-demonstration)
for those flows. Record the browser, passkey provider, commit, and observed
results. The local setup screen has been checked. A funded end-to-end
Testnet4 run is pending.


For an interface smoke check, switch between Create and Restore, then use a
disposable purse to check the balance, Receive QR and Copy, One recipient, Multiple recipients,
and Sweep forms, and Backup. Check that switching send modes clears a pending
review, and locking clears the visible receive address and review. Check these
screens at a narrow viewport as well as desktop.

Check a saved backup, generate another receive address, and confirm the
green backup badge stays visible on the home screen. Recheck the original
file and confirm that a newer export is offered as optional.
The backup screen should show the saved address count, including retired
addresses, and how many addresses were generated since that copy.

After Quick restore, check the balance and address list, then confirm with
**Everything looks right**. Verify that Receive and Send appear and the
confirmation stays dismissed after relocking and unlocking. Open **Security**
to find the monitored addresses, full scan, and optional transfer.


For the receive watcher, reserve a fresh address and keep the purse open in
the foreground. Fund it with test sats. Check that the receive screen shows
the amount, status, and explorer link, then inspect the same transaction in
Recent activity. Refresh after confirmation. Send test sats with change
and check that it appears once, with the wallet's net debit including the fee.
Also check that locking clears the visible activity and stops the watcher.

For the installed app, check the manifest and icons at the GitHub Pages URL.
Install from a supported browser, reopen online, then turn off the connection
and reload to check the offline message. Check the public share URL in a
preview-capable service after deployment.

For deployment testing, read the version below **Basic Orange Purse** in
the upper left. GitHub Actions supplies the workflow run number and attempt
for every Pages build. The release version comes from `package.json`.
After Pages deploys, reload the browser or reopen the installed app online
and confirm that the label matches the new run. An already-open purse can
finish its current operation before reloading.
