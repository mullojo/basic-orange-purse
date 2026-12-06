# Basic Orange Purse

Basic Orange Purse v0.2.0 is a browser-based **Testnet4-only** prototype for
Phase 1 Bitcoin quantum resilience. It keeps one signing root locally and
uses today's native SegWit. Create a purse, reserve an address for each
payment, review which keys a spend will expose, and recover from an encrypted
file.

## Run locally

With Node.js 24 and pnpm 11.25.0 installed:

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm run check
python3 -m http.server 4173 --bind localhost
```

Open [localhost:4173](http://localhost:4173). Use a WebAuthn PRF-capable browser
and passkey provider. Use one tab per origin. The bundled app loads no remote
JavaScript. It queries mempool.space for Testnet4 addresses, previous
transactions, and broadcast, so that service can observe the queries.

This is a fresh prototype with a new vault format and storage database.
v0.1.x backups belong to the earlier prototype. To demonstrate restore or
create a second purse, use a separate browser profile and keep both profiles'
backups available.

## See Phase 1 in action

The [Phase 1 design and demo](docs/phase-1.md) explains what to measure and
walks through the same-address deposits, fresh change, late deposits, and
encrypted recovery demonstration. See the [security model](docs/security-model.md),
[security policy](SECURITY.md), and [contributing guide](CONTRIBUTING.md).

## Human contribution

The [Human Value Blocks ledger](docs/HUMAN_VALUE_BLOCKS.md) records a provisional
estimate of **10 VBs ≈ 10 human hours · $1,000 of contributed value**, prepared
November 1, 2026, covering the original purse development and standalone open
source preparation. Contributor review is pending. This is recognition of
human effort and a voluntary gift-support baseline; gifts received are separate.

## License

[MIT](LICENSE). See [third-party dependencies](THIRD_PARTY.md).
