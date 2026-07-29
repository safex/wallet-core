import assert from 'node:assert/strict';
import test from 'node:test';
import * as wallet_core from '../src/index.js';

test('public API exposes stateless wallet primitives', () => {
    const required = [
        'create_wallet_identity',
        'restore_wallet_identity_from_swif',
        'encode_wallet_address',
        'parse_block',
        'parse_transaction',
        'detect_owned_outputs',
        'select_utxos_smart',
        'build_prepared_tx',
        'normalize_mixin',
        'mixin_to_ring_size',
        'ring_size_to_mixin',
        'assert_ring_size_matches_mixin',
        'normalize_asset_type',
        'normalize_asset_amounts',
        'assert_asset_conservation',
        'get_daemon_output_type',
    ];

    for (const name of required) {
        assert.equal(typeof wallet_core[name], 'function', `${name} must be exported`);
    }

    assert.equal(wallet_core.ASSET_CASH, 'cash');
    assert.equal(wallet_core.ASSET_TOKEN, 'token');
    assert.equal(wallet_core.OUT_TYPE_CASH, 0);
    assert.equal(wallet_core.OUT_TYPE_TOKEN, 1);

    const forbidden = [
        'open_wallet',
        'wallet_session',
        'daemon_rpc',
        'wallet_exists',
        'initialize_wallet_files',
    ];

    for (const name of forbidden) {
        assert.equal(name in wallet_core, false, `${name} must not be part of wallet-core`);
    }
});
