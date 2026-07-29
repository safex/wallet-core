# Changelog

## 0.1.0-alpha.4

- Added SFT input and output serialization for version-1 transactions.
- Added mixed SFT transfers with separate SFX fee inputs and change.
- Enforced independent SFX/SFT conservation and whole-token SFT amounts.
- Added asset-specific daemon output-type helpers for cash and token rings.
- Canonically ordered complete input records by descending key image before signing.
- Added mixed-asset serialization, conservation, API, and signing regression tests.

## 0.1.0-alpha.3

- Removed the repository branding guard test.
- Updated repository metadata to `safex/wallet-core`.
- Switched key-generation randomness to the standard Web Crypto interface.
- Removed `Buffer` usage from transaction-extra parsing.

## 0.1.0-alpha.2

- Added caller-defined transaction mixin.
- Added mixin/ring-size conversion and validation helpers.
- Enforced exactly `mixin + 1` ring members and key offsets per input.
- Included mixin and ring size in built transaction results.

## 0.1.0-alpha.1

- Initial stateless Safex wallet-core package.
- Canonical GitHub-pinned `@safex/swif` and `@safex/base58` dependencies.
- Wallet identity generation and restoration.
- Safex block and transaction parsing.
- SFX/SFT output classification and ownership detection.
- Output private-key and key-image derivation.
- SFX transaction selection, serialization, ring signing, and construction.
