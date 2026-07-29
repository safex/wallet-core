const ASSET_CASH = 'cash';
const ASSET_TOKEN = 'token';

const CASH_INPUT_TAG = '02';
const TOKEN_INPUT_TAG = '04';
const CASH_OUTPUT_TAG = '02';
const TOKEN_OUTPUT_TAG = '03';

const OUT_TYPE_CASH = 0;
const OUT_TYPE_TOKEN = 1;
const SAFEX_ATOMIC_UNIT = 10000000000n;

function to_bigint(value, name) {
    try {
        return typeof value === 'bigint' ? value : BigInt(value ?? 0);
    } catch {
        throw new Error(`${name}: invalid bigint-like value`);
    }
}

function normalize_asset_type(value, { amount = 0n, token_amount = 0n } = {}) {
    if (value !== undefined && value !== null && value !== '') {
        const normalized = String(value).toLowerCase();
        if (normalized !== ASSET_CASH && normalized !== ASSET_TOKEN) {
            throw new Error(`asset_type: unsupported value ${value}`);
        }
        return normalized;
    }

    const cash = to_bigint(amount, 'amount');
    const token = to_bigint(token_amount, 'token_amount');

    if (cash > 0n && token > 0n) {
        throw new Error('asset_type: cash and token amounts cannot both be positive');
    }

    return token > 0n ? ASSET_TOKEN : ASSET_CASH;
}

function normalize_asset_amounts(record = {}, name = 'asset') {
    const amount = to_bigint(record.amount ?? 0, `${name}.amount`);
    const token_amount = to_bigint(
        record.token_amount ?? record.tokenAmount ?? 0,
        `${name}.token_amount`,
    );

    if (amount < 0n || token_amount < 0n) {
        throw new Error(`${name}: amounts cannot be negative`);
    }

    const asset_type = normalize_asset_type(
        record.asset_type ?? record.assetType,
        { amount, token_amount },
    );

    if (asset_type === ASSET_CASH && token_amount !== 0n) {
        throw new Error(`${name}: cash records must have token_amount = 0`);
    }

    if (asset_type === ASSET_TOKEN && amount !== 0n) {
        throw new Error(`${name}: token records must have amount = 0`);
    }

    if (
        asset_type === ASSET_TOKEN
        && token_amount > 0n
        && token_amount % SAFEX_ATOMIC_UNIT !== 0n
    ) {
        throw new Error(`${name}: Safex Token transfers must use whole SFT amounts`);
    }

    return {
        asset_type,
        amount,
        token_amount,
    };
}

function assert_positive_asset_amount(record, name = 'asset') {
    const normalized = normalize_asset_amounts(record, name);
    const value = normalized.asset_type === ASSET_TOKEN
        ? normalized.token_amount
        : normalized.amount;

    if (value <= 0n) {
        throw new Error(`${name}: selected asset amount must be positive`);
    }

    return normalized;
}

function assert_whole_token_amount(value, name = 'token_amount') {
    const amount = to_bigint(value, name);
    if (amount <= 0n) {
        throw new Error(`${name}: expected a positive token amount`);
    }
    if (amount % SAFEX_ATOMIC_UNIT !== 0n) {
        throw new Error(`${name}: Safex Token transfers must use whole SFT amounts`);
    }
    return amount;
}

function get_input_variant_tag(asset_type) {
    return normalize_asset_type(asset_type) === ASSET_TOKEN
        ? TOKEN_INPUT_TAG
        : CASH_INPUT_TAG;
}

function get_output_variant_tag(asset_type) {
    return normalize_asset_type(asset_type) === ASSET_TOKEN
        ? TOKEN_OUTPUT_TAG
        : CASH_OUTPUT_TAG;
}

function get_daemon_output_type(asset_type) {
    return normalize_asset_type(asset_type) === ASSET_TOKEN
        ? OUT_TYPE_TOKEN
        : OUT_TYPE_CASH;
}

function sum_asset_records(records = []) {
    let cash = 0n;
    let token = 0n;

    for (let index = 0; index < records.length; index += 1) {
        const normalized = normalize_asset_amounts(records[index], `records[${index}]`);
        cash += normalized.amount;
        token += normalized.token_amount;
    }

    return { cash, token };
}

function assert_asset_conservation({ inputs = [], outputs = [], expected_fee = null } = {}) {
    if (!Array.isArray(inputs) || inputs.length === 0) {
        throw new Error('asset conservation requires at least one input');
    }
    if (!Array.isArray(outputs) || outputs.length === 0) {
        throw new Error('asset conservation requires at least one output');
    }

    const input_totals = sum_asset_records(inputs);
    const output_totals = sum_asset_records(outputs);

    if (input_totals.token !== output_totals.token) {
        throw new Error(
            `token conservation failed: inputs=${input_totals.token} outputs=${output_totals.token}`,
        );
    }

    if (input_totals.cash < output_totals.cash) {
        throw new Error(
            `cash conservation failed: inputs=${input_totals.cash} outputs=${output_totals.cash}`,
        );
    }

    const fee = input_totals.cash - output_totals.cash;
    if (expected_fee !== null && expected_fee !== undefined) {
        const normalized_expected_fee = to_bigint(expected_fee, 'expected_fee');
        if (fee !== normalized_expected_fee) {
            throw new Error(
                `cash fee mismatch: derived=${fee} expected=${normalized_expected_fee}`,
            );
        }
    }

    return {
        cash_inputs: input_totals.cash,
        cash_outputs: output_totals.cash,
        token_inputs: input_totals.token,
        token_outputs: output_totals.token,
        fee,
    };
}

function build_input_json_variant(input) {
    const normalized = normalize_asset_amounts(input, 'input');
    const key_offsets = input.keyOffsets ?? input.key_offsets ?? [];
    const k_image = input.keyImage ?? input.key_image ?? input.k_image;

    if (normalized.asset_type === ASSET_TOKEN) {
        return {
            key_token: {
                token_amount: normalized.token_amount.toString(),
                key_offsets,
                k_image,
            },
        };
    }

    return {
        key: {
            amount: normalized.amount.toString(),
            key_offsets,
            k_image,
        },
    };
}

function build_output_json_target(output) {
    const normalized = normalize_asset_amounts(output, 'output');
    const key = output.outPubKey ?? output.out_pub_key;
    return normalized.asset_type === ASSET_TOKEN
        ? { key_token: key }
        : { key };
}

export {
    ASSET_CASH,
    ASSET_TOKEN,
    CASH_INPUT_TAG,
    TOKEN_INPUT_TAG,
    CASH_OUTPUT_TAG,
    TOKEN_OUTPUT_TAG,
    OUT_TYPE_CASH,
    OUT_TYPE_TOKEN,
    SAFEX_ATOMIC_UNIT,
    normalize_asset_type,
    normalize_asset_amounts,
    assert_positive_asset_amount,
    assert_whole_token_amount,
    get_input_variant_tag,
    get_output_variant_tag,
    get_daemon_output_type,
    sum_asset_records,
    assert_asset_conservation,
    build_input_json_variant,
    build_output_json_target,
};
