# @safex/wallet-core

Stateless Safex wallet primitives for applications, services, command-line
wallets, and SafexSuperSync.

This package generates and restores wallet identities, encodes Safex addresses,
parses blocks and transactions, detects wallet-owned SFX and SFT outputs,
derives output private keys and key images, selects UTXOs, and builds and signs
SFX and SFT transactions.

It deliberately does not choose how an application synchronizes or stores data.

## Architecture

```text
@safex/base58
       ↑
@safex/swif
       ↑
@safex/wallet-core
       ↑
CLI / website / SafexSuperSync / other applications
```

The GitHub dependencies are pinned to exact commits until the two lower-level
packages are published to npm.

## What the package does

- generate deterministic Safex wallet keys;
- restore an identity from SWIF, a private spend key, full keys, or a seed;
- derive public keys and Safex addresses;
- validate and decode Safex addresses;
- parse Safex blocks and transactions without persistence;
- distinguish SFX and SFT outputs;
- detect outputs owned by a wallet;
- optionally derive output private keys and key images;
- convert SFX display amounts and atomic amounts;
- select local UTXOs supplied by the calling application;
- calculate fees and change;
- build, serialize, and ring-sign version-1 SFX and SFT transactions with caller-defined mixin;
- fund SFT transaction fees with separate SFX inputs and produce change for both assets;
- enforce independent SFX/SFT conservation and canonical multi-input ordering.

## What the package does not do

- no filesystem wallet;
- no database or UTXO persistence;
- no full-node RPC client;
- no automatic block scanning;
- no balance cache or transaction history;
- no server-assisted synchronization;
- no daemon RPC transport or automatic decoy retrieval.

Those responsibilities belong to the consuming application. SafexSuperSync can
supply blocks, transactions, UTXOs, spend status, and history while this package
performs the deterministic wallet and signing work.

## Install from GitHub

```bash
npm install github:safex/wallet-core
```

Node.js 20.19 or newer is required.

## Generate keys

```js
import { create_wallet_identity } from '@safex/wallet-core';

const identity = create_wallet_identity({ network: 'mainnet' });

console.log(identity.address);
console.log(identity.swif);
console.log(identity.private_spend_key);
```


## Restore from SWIF

```js
import { restore_wallet_identity_from_swif } from '@safex/wallet-core';

const identity = restore_wallet_identity_from_swif({
    swif: process.env.SAFEX_SWIF,
    expected_network: 'mainnet',
});
```

## Parse and inspect a transaction

```js
import {
    detect_owned_outputs,
    parse_transaction,
} from '@safex/wallet-core';

const transaction = parse_transaction(raw_transaction, {
    txid,
    block_height,
});

const owned_outputs = detect_owned_outputs({
    transaction,
    public_spend_key: identity.public_spend_key,
    private_view_key: identity.private_view_key,
    private_spend_key: identity.private_spend_key,
});
```

Omit `private_spend_key` when only ownership detection is required. Supplying it
also derives the output private key and key image.

## Build a prepared SFX or SFT transaction

```js
import { build_prepared_tx } from '@safex/wallet-core/transactions';

const built = build_prepared_tx({
    mixin: 6, // six decoys; ring size must be seven
    inputs: prepared_inputs,
    outputs: prepared_outputs,
    version: 1,
    unlock_time: 0,
});

console.log(built.tx_hash);
console.log(built.raw_tx_hex);
```

The calling application defines `mixin` and supplies exactly `mixin + 1` ring
members and key offsets for every input. When omitted, `mixin` defaults to `6`.
The application is also responsible for selected spendable UTXOs, asset-correct
ring members, global output indexes, fee policy, and destination data. For SFT
transfers, supply token inputs/outputs with `asset_type: 'token'` and fund the
network fee with one or more cash inputs using `asset_type: 'cash'`.

## Integration rule

Treat this package as a deterministic engine:

```text
external sync/storage system
    → normalized blocks, transactions, UTXOs and rings
    → @safex/wallet-core
    → parsed ownership data or signed transaction bytes
```

See [docs/API.md](docs/API.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## License

BSD 3-Clause.
