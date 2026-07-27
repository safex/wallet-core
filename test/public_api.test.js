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
    ];

    for (const name of required) {
        assert.equal(typeof wallet_core[name], 'function', `${name} must be exported`);
    }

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
