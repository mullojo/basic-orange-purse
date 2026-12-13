# Third-party dependencies

Runtime modules are installed from the package registry, locked by
[pnpm-lock.yaml](pnpm-lock.yaml), and served as one local browser bundle.

| Package | Role |
| --- | --- |
| [@scure/bip32](https://github.com/paulmillr/scure-bip32) | Local BIP32 key derivation |
| [@scure/btc-signer](https://github.com/paulmillr/scure-btc-signer) | Address validation, transaction parsing, and signing |
| [@noble/ciphers](https://github.com/paulmillr/noble-ciphers) | XChaCha20-Poly1305 |
| [@noble/hashes](https://github.com/paulmillr/noble-hashes) | Argon2id and HKDF-SHA512 |
| [Vue](https://vuejs.org/) | Local wallet interface with precompiled templates |
| [Lucide](https://lucide.dev/) | Bundled interface icons |
| [node-qrcode](https://github.com/soldair/node-qrcode) | Encode receive addresses on-device |
| [Tailwind CSS](https://tailwindcss.com/) | Compile the local stylesheet at build time |
| [esbuild](https://esbuild.github.io/) | Local build, development only |
| [highlight.js](https://highlightjs.org/) | Syntax highlighting for documentation, build time only |

The packages retain their licenses. mempool.space provides address history,
UTXO data, previous transaction bytes, and Testnet4 broadcast. The app does
not use it for derivation or signing.
