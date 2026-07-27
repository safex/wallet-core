import assert from 'node:assert/strict';
import test from 'node:test';
import {
    DEFAULT_MIXIN,
    assert_ring_size_matches_mixin,
    build_prepared_tx,
    fast_hash,
    generate_key_image,
    generate_ring_signature_v1,
    mixin_to_ring_size,
    normalize_mixin,
    random_private_key,
    secret_key_to_public_key,
    ring_size_to_mixin,
    select_utxos_smart,
    trace_verify_ring_signature_v1,
} from '../src/index.js';

test('mixin helpers expose the default and convert ring sizes', () => {
    assert.equal(DEFAULT_MIXIN, 6);
    assert.equal(normalize_mixin(2), 2);
    assert.equal(mixin_to_ring_size(2), 3);
    assert.equal(ring_size_to_mixin(3), 2);
    assert.equal(assert_ring_size_matches_mixin(3, 2), 3);
    assert.throws(() => normalize_mixin(0), /greater than or equal to 1/);
});

test('mixin 6 produces a valid seven-member ring signature', () => {
    const ring_secrets = Array.from({ length: 7 }, random_private_key);
    const ring_pubs = ring_secrets.map(secret_key_to_public_key);
    const real_index = 3;
    const private_output_key = ring_secrets[real_index];
    const key_image = generate_key_image(
        ring_pubs[real_index],
        private_output_key
    );
    const prefix_hash = fast_hash('00');
    const signatures = generate_ring_signature_v1(
        prefix_hash,
        ring_pubs,
        key_image,
        real_index,
        private_output_key
    );

    assert.equal(signatures.length, 7);
    assert.equal(
        trace_verify_ring_signature_v1(prefix_hash, ring_pubs, key_image, signatures),
        true
    );
});

test('selects caller-supplied spendable UTXOs without persistence', () => {
    const utxos = [
        { id: 'a', txid: '11'.repeat(32), vout_index: 0, mined_height: 10, amount_atomic: '100', spent: false, locked: false, unlocked: true },
        { id: 'b', txid: '22'.repeat(32), vout_index: 1, mined_height: 11, amount_atomic: '250', spent: false, locked: false, unlocked: true },
    ];
    const selected = select_utxos_smart({
        utxos,
        target_amount_atomic: '200',
        fee_atomic: '10',
    });

    assert.equal(selected.selected_input_count, 1);
    assert.equal(selected.selected_utxos[0].id, 'b');
});

test('builds and signs a synthetic version-1 SFX transaction', async () => {
    const ring_secrets = Array.from({ length: 7 }, random_private_key);
    const ring_pubs = ring_secrets.map(secret_key_to_public_key);
    const real_index = 2;
    const recipient_private_spend_key = random_private_key();
    const recipient_private_view_key = random_private_key();
    const recipient_public_spend_key = secret_key_to_public_key(recipient_private_spend_key);
    const recipient_public_view_key = secret_key_to_public_key(recipient_private_view_key);
    const key_image = generate_key_image(
        ring_pubs[real_index],
        ring_secrets[real_index]
    );
    const prepared = {
        version: 1,
        mixin: 6,
        unlock_time: 0,
        inputs: [{
            amount: '10000000000',
            key_image,
            key_offsets: ['1', '2', '3', '4', '5', '6', '7'],
            ring_pubs,
            real_index,
            x_real: ring_secrets[real_index],
        }],
        outputs: [{
            amount: '9990000000',
            token_amount: '0',
            recipient_spend_pub: recipient_public_spend_key,
            recipient_view_pub: recipient_public_view_key,
            is_change: false,
        }],
    };
    const built = build_prepared_tx(prepared);

    assert.match(built.tx_hash, /^[0-9a-f]{64}$/);
    assert.match(built.raw_tx_hex, /^[0-9a-f]+$/);
    assert.equal(built.mixin, 6);
    assert.equal(built.ring_size, 7);
    assert.equal(built.signatures[0].length, 7);
});

test('builds a transaction with a caller-defined mixin', () => {
    const mixin = 2;
    const ring_size = mixin_to_ring_size(mixin);
    const ring_secrets = Array.from({ length: ring_size }, random_private_key);
    const ring_pubs = ring_secrets.map(secret_key_to_public_key);
    const real_index = 1;
    const recipient_public_spend_key = secret_key_to_public_key(random_private_key());
    const recipient_public_view_key = secret_key_to_public_key(random_private_key());
    const key_image = generate_key_image(ring_pubs[real_index], ring_secrets[real_index]);

    const built = build_prepared_tx({
        version: 1,
        mixin,
        inputs: [{
            amount: '10000000000',
            key_image,
            key_offsets: ['11', '22', '33'],
            ring_pubs,
            real_index,
            x_real: ring_secrets[real_index],
        }],
        outputs: [{
            amount: '9990000000',
            token_amount: '0',
            recipient_spend_pub: recipient_public_spend_key,
            recipient_view_pub: recipient_public_view_key,
        }],
    });

    assert.equal(built.mixin, 2);
    assert.equal(built.ring_size, 3);
    assert.equal(built.signatures[0].length, 3);
});

test('rejects ring data that does not match the selected mixin', () => {
    const ring_secrets = Array.from({ length: 3 }, random_private_key);
    const ring_pubs = ring_secrets.map(secret_key_to_public_key);
    const recipient_public_spend_key = secret_key_to_public_key(random_private_key());
    const recipient_public_view_key = secret_key_to_public_key(random_private_key());
    const key_image = generate_key_image(ring_pubs[0], ring_secrets[0]);

    assert.throws(() => build_prepared_tx({
        mixin: 6,
        inputs: [{
            amount: '100',
            key_image,
            key_offsets: ['1', '2', '3'],
            ring_pubs,
            real_index: 0,
            x_real: ring_secrets[0],
        }],
        outputs: [{
            amount: '90',
            recipient_spend_pub: recipient_public_spend_key,
            recipient_view_pub: recipient_public_view_key,
        }],
    }), /expected 7 members for mixin 6/);
});
