# Architecture

`@safex/wallet-core` is intentionally stateless.

## Caller-owned state

The consuming application owns:

- restore height and synchronization checkpoints;
- UTXO and transfer persistence;
- balances and transaction history;
- pending-spend locks;
- full-node or SafexSuperSync transport;
- reorganization handling;
- authentication and user sessions.

## Wallet-core-owned behavior

The package owns deterministic protocol behavior:

- key generation and derivation;
- SWIF import/export through `@safex/swif`;
- Safex Base58 through `@safex/base58`;
- address encoding and validation;
- transaction and block normalization;
- output ownership detection;
- output secret-key and key-image derivation;
- SFX input selection helpers;
- SFX/SFT asset normalization and independent conservation checks;
- cash and token transaction variant serialization;
- canonical descending key-image ordering for complete input records;
- caller-defined mixin validation;
- transaction serialization and signing.
