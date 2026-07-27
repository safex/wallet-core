import assert from 'node:assert/strict';
import test from 'node:test';
import {
    create_wallet_identity,
    detect_owned_outputs,
    parse_block,
    parse_transaction,
    random_private_key,
    secret_key_to_public_key,
    generate_key_derivation,
    derive_output_public_key,
} from '../src/index.js';

function hex_bytes(hex) {
    return [...Buffer.from(hex, 'hex')];
}

test('parses SFX and SFT outputs', () => {
    const parsed = parse_transaction({
        version: 1,
        unlock_time: 0,
        extra: [],
        vin: [],
        vout: [
            { amount: '25000000000', target: { key: '11'.repeat(32) } },
            { token_amount: '42', target: { key_token: '22'.repeat(32) } },
        ],
    });

    assert.equal(parsed.outputs[0].asset_type, 'cash');
    assert.equal(parsed.outputs[0].amount_atomic, '25000000000');
    assert.equal(parsed.outputs[1].asset_type, 'token');
    assert.equal(parsed.outputs[1].token_amount, '42');
});

test('detects an owned output and derives its key image', () => {
    const identity = create_wallet_identity({ include_seed_phrase: false });
    const transaction_private_key = random_private_key();
    const transaction_public_key = secret_key_to_public_key(transaction_private_key);
    const sender_derivation = generate_key_derivation(
        identity.public_view_key,
        transaction_private_key
    );
    const output_public_key = derive_output_public_key(
        sender_derivation,
        0,
        identity.public_spend_key
    );
    const raw_transaction = {
        version: 1,
        unlock_time: 0,
        extra: [1, ...hex_bytes(transaction_public_key)],
        vin: [],
        vout: [{
            amount: '12500000000',
            target: { key: output_public_key },
        }],
    };
    const parsed = parse_transaction(raw_transaction, {
        txid: 'ab'.repeat(32),
        block_height: 123,
    });
    const hits = detect_owned_outputs({
        transaction: parsed,
        public_spend_key: identity.public_spend_key,
        private_view_key: identity.private_view_key,
        private_spend_key: identity.private_spend_key,
    });

    assert.equal(hits.length, 1);
    assert.equal(hits[0].amount_atomic, '12500000000');
    assert.match(hits[0].private_output_key, /^[0-9a-f]{64}$/);
    assert.match(hits[0].key_image, /^[0-9a-f]{64}$/);
});

test('parses block envelopes without maintaining state', () => {
    const parsed = parse_block({
        block_header: {
            height: 500,
            hash: 'aa'.repeat(32),
            prev_hash: 'bb'.repeat(32),
            timestamp: 123456,
        },
        tx_hashes: ['cc'.repeat(32)],
    });

    assert.equal(parsed.height, 500);
    assert.equal(parsed.transaction_hashes.length, 1);
    assert.equal(parsed.transactions.length, 0);
});
