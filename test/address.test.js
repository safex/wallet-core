import assert from 'node:assert/strict';
import test from 'node:test';
import {
    create_wallet_identity,
    decode_wallet_address,
    encode_wallet_address,
    is_valid_wallet_address,
} from '../src/index.js';

test('Safex address round trip uses canonical Base58 dependency', () => {
    const identity = create_wallet_identity({ include_seed_phrase: false });
    const address = encode_wallet_address({
        public_spend_key: identity.public_spend_key,
        public_view_key: identity.public_view_key,
    });
    const decoded = decode_wallet_address({ address });

    assert.equal(decoded.public_spend_key, identity.public_spend_key);
    assert.equal(decoded.public_view_key, identity.public_view_key);
    assert.equal(decoded.prefix_decimal, 268449688);
    assert.equal(is_valid_wallet_address(address), true);
});

test('Safex address rejects a damaged checksum', () => {
    const identity = create_wallet_identity({ include_seed_phrase: false });
    const last = identity.address.at(-1) === '1' ? '2' : '1';
    const damaged = `${identity.address.slice(0, -1)}${last}`;

    assert.equal(is_valid_wallet_address(damaged), false);
    assert.throws(() => decode_wallet_address({ address: damaged }));
});
