import assert from 'node:assert/strict';
import test from 'node:test';
import {
    create_wallet_identity,
    restore_wallet_identity_from_spend_key,
    restore_wallet_identity_from_swif,
    to_public_wallet_identity,
} from '../src/index.js';

const vector = Object.freeze({
    private_spend_key: '0100000000000000000000000000000000000000000000000000000000000000',
    private_view_key: '06c0f15cce848179f575821411bac9878ec4f8e5bc173827ba75cb10a63a9605',
    swif: 'SWIF11AhgWoY6vwR11111111111111111111111111111111111115oAP6K',
});

test('creates a complete deterministic wallet identity', () => {
    const identity = create_wallet_identity();

    assert.match(identity.private_spend_key, /^[0-9a-f]{64}$/);
    assert.match(identity.private_view_key, /^[0-9a-f]{64}$/);
    assert.match(identity.public_spend_key, /^[0-9a-f]{64}$/);
    assert.match(identity.public_view_key, /^[0-9a-f]{64}$/);
    assert.match(identity.address, /^[1-9A-HJ-NP-Za-km-z]+$/);
    assert.match(identity.swif, /^SWIF1[1-9A-HJ-NP-Za-km-z]{54}$/);
});

test('restores the canonical SWIF vector', () => {
    const identity = restore_wallet_identity_from_swif({
        swif: vector.swif,
        expected_network: 'mainnet',
    });

    assert.equal(identity.private_spend_key, vector.private_spend_key);
    assert.equal(identity.private_view_key, vector.private_view_key);
    assert.equal(identity.swif, vector.swif);
});

test('spend-key restoration reproduces the same identity', () => {
    const first = restore_wallet_identity_from_spend_key({
        private_spend_key: vector.private_spend_key,
    });
    const second = restore_wallet_identity_from_swif({ swif: vector.swif });

    assert.equal(first.address, second.address);
    assert.deepEqual(to_public_wallet_identity(first), to_public_wallet_identity(second));
});
