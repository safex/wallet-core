# API

## Identity

- `create_wallet_identity(options)`
- `restore_wallet_identity_from_swif(options)`
- `restore_wallet_identity_from_spend_key(options)`
- `restore_wallet_identity_from_keys(options)`
- `restore_wallet_identity_from_seed(options)`
- `to_public_wallet_identity(identity)`

Identity objects contain normalized private/public key names and compatibility
aliases for existing Safex code.

## SWIF

Re-exported from `@safex/swif`:

- `encode_swif`
- `decode_swif`
- `is_valid_swif`
- `derive_private_view_key`
- `is_valid_private_spend_key`

## Addresses

- `encode_wallet_address`
- `decode_wallet_address`
- `is_valid_wallet_address`
- `encode_varint`
- `decode_varint`

## Parsing

- `parse_block`
- `parse_transaction`
- `extract_transaction_public_key`
- `classify_transaction_output`
- `get_output_target_key`
- `detect_owned_outputs`

## Transaction construction

Available from the main export and `@safex/wallet-core/transactions`:

- `select_utxos_smart`
- `calculate_fee`
- `decompose_change`
- `derive_tx_output_key`
- `derive_tx_output_keys`
- `build_prepared_tx`
- `normalize_mixin`
- `mixin_to_ring_size`
- `ring_size_to_mixin`
- `assert_ring_size_matches_mixin`
- `generate_ring_signature_v1`
- `trace_verify_ring_signature_v1`
- serializers for version-1 cash and token transactions
- `normalize_asset_type`
- `normalize_asset_amounts`
- `assert_asset_conservation`
- `assert_whole_token_amount`
- `get_daemon_output_type`

## Crypto convenience API

Available from `@safex/wallet-core/crypto`:

- `random_private_key`
- `secret_key_to_public_key`
- `fast_hash`
- `generate_key_derivation`
- `derive_output_public_key`
- `derive_output_private_key`
- `generate_key_image`
- `is_valid_private_scalar`


### Configurable mixin

`build_prepared_tx({ mixin, inputs, outputs })` accepts a transaction-level
mixin. Each input must contain exactly `mixin + 1` public ring members and the
same number of global key offsets. The default mixin is `6`.


### Mixed SFX/SFT transactions

`build_prepared_tx` accepts cash and token input/output records. Token transfers
must conserve SFT exactly, while the difference between cash inputs and outputs
is the SFX network fee. Before prefix serialization and signing, complete input
records are ordered by descending key image to match Safex consensus behavior.
