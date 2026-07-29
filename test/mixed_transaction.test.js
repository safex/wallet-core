import assert from 'node:assert/strict';
import test from 'node:test';
import {
    generate_key_image,
    random_private_key,
    secret_key_to_public_key,
} from '../src/crypto/primitives.js';
import { build_prepared_tx } from '../src/transactions/build_prepared_tx.js';

function make_input({ asset_type, amount, token_amount, offset_base, real_index }) {
    const ring_secrets = Array.from({ length: 7 }, random_private_key);
    const ring_pubs = ring_secrets.map(secret_key_to_public_key);

    return {
        asset_type,
        amount,
        token_amount,
        key_image: generate_key_image(
            ring_pubs[real_index],
            ring_secrets[real_index],
        ),
        key_offsets: Array.from(
            { length: 7 },
            (_, index) => String(offset_base + index),
        ),
        ring_pubs,
        real_index,
        x_real: ring_secrets[real_index],
    };
}

test('sorts complete mixed inputs by descending key image before signing', () => {
    const token_input = make_input({
        asset_type: 'token',
        amount: '0',
        token_amount: '1000000000000',
        offset_base: 100,
        real_index: 2,
    });
    const cash_input = make_input({
        asset_type: 'cash',
        amount: '2000000000',
        token_amount: '0',
        offset_base: 200,
        real_index: 4,
    });

    // Deliberately provide complete input records in ascending key-image order.
    const inputs = [token_input, cash_input].sort((left, right) => (
        left.key_image < right.key_image ? -1 : left.key_image > right.key_image ? 1 : 0
    ));
    const expected_key_images = [...inputs]
        .map((input) => input.key_image)
        .sort((left, right) => (
            left === right ? 0 : left > right ? -1 : 1
        ));
    const expected_asset_by_key_image = new Map(
        inputs.map((input) => [input.key_image, input.asset_type]),
    );

    const built = build_prepared_tx({
        version: 1,
        mixin: 6,
        unlock_time: 0,
        fee: '1340000000',
        inputs,
        outputs: [
            {
                asset_type: 'token',
                amount: '0',
                token_amount: '10000000000',
                out_pub_key: secret_key_to_public_key(random_private_key()),
            },
            {
                asset_type: 'token',
                amount: '0',
                token_amount: '990000000000',
                out_pub_key: secret_key_to_public_key(random_private_key()),
                is_change: true,
            },
            {
                asset_type: 'cash',
                amount: '660000000',
                token_amount: '0',
                out_pub_key: secret_key_to_public_key(random_private_key()),
                is_change: true,
            },
        ],
    });

    assert.deepEqual(
        built.tx_json.vin.map((input) => input.k_image),
        expected_key_images,
    );
    assert.deepEqual(
        built.tx_json.vin.map((input) => input.asset_type),
        expected_key_images.map((key_image) => expected_asset_by_key_image.get(key_image)),
    );
    assert.equal(built.signatures.length, 2);
    assert.equal(built.signatures[0].length, 7);
    assert.equal(built.signatures[1].length, 7);
    assert.deepEqual(built.conservation, {
        cash_inputs: '2000000000',
        cash_outputs: '660000000',
        token_inputs: '1000000000000',
        token_outputs: '1000000000000',
        fee: '1340000000',
    });
});
