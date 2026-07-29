import test from 'node:test';
import assert from 'node:assert/strict';
import {
    ASSET_CASH,
    ASSET_TOKEN,
    assert_asset_conservation,
    assert_whole_token_amount,
    get_daemon_output_type,
} from '../src/transactions/asset_types.js';
import {
    serialize_input_v1,
    serialize_output_v1,
} from '../src/transactions/serializer.js';

const key = '11'.repeat(32);

const input_common = {
    keyImage: key,
    keyOffsets: ['5', '8'],
};

const output_common = {
    outPubKey: key,
};

test('serializes cash and token input variants with distinct tags', () => {
    const cash = serialize_input_v1({
        ...input_common,
        asset_type: ASSET_CASH,
        amount: 9n,
        token_amount: 0n,
    });
    const token = serialize_input_v1({
        ...input_common,
        asset_type: ASSET_TOKEN,
        amount: 0n,
        token_amount: 10000000000n,
    });

    assert.equal(cash.slice(0, 2), '02');
    assert.equal(token.slice(0, 2), '04');
});

test('serializes cash and token output variants with distinct tags', () => {
    const cash = serialize_output_v1({
        ...output_common,
        asset_type: ASSET_CASH,
        amount: 9n,
        token_amount: 0n,
    });
    const token = serialize_output_v1({
        ...output_common,
        asset_type: ASSET_TOKEN,
        amount: 0n,
        token_amount: 10000000000n,
    });

    assert.match(cash, /^090002/);
    assert.match(token, /^0080c8afa02503/);
});

test('validates mixed SFX fee and SFT conservation independently', () => {
    const result = assert_asset_conservation({
        inputs: [
            { asset_type: ASSET_TOKEN, amount: 0n, token_amount: 1000000000000n },
            { asset_type: ASSET_CASH, amount: 10000000000n, token_amount: 0n },
        ],
        outputs: [
            { asset_type: ASSET_TOKEN, amount: 0n, token_amount: 100000000000n },
            { asset_type: ASSET_TOKEN, amount: 0n, token_amount: 900000000000n },
            { asset_type: ASSET_CASH, amount: 9733000000n, token_amount: 0n },
        ],
        expected_fee: 267000000n,
    });

    assert.equal(result.fee, 267000000n);
    assert.equal(result.token_inputs, result.token_outputs);
});

test('rejects token creation and fractional SFT transfer amounts', () => {
    assert.throws(() => assert_asset_conservation({
        inputs: [{ asset_type: ASSET_TOKEN, token_amount: 10000000000n }],
        outputs: [{ asset_type: ASSET_TOKEN, token_amount: 20000000000n }],
    }), /token conservation failed/);

    assert.throws(() => assert_whole_token_amount(10000000001n), /whole SFT/);
    assert.equal(assert_whole_token_amount(10000000000n), 10000000000n);
});

test('maps cash and token rings to separate daemon output pools', () => {
    assert.equal(get_daemon_output_type(ASSET_CASH), 0);
    assert.equal(get_daemon_output_type(ASSET_TOKEN), 1);
});
