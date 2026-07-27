import cn from '../crypto/cnutil_signing.js';

function is_hex_64(value) {
    return typeof value === 'string' && /^[0-9a-fA-F]{64}$/.test(value);
}

function hex_to_bytes(hex) {
    const output = new Uint8Array(hex.length / 2);

    for (let index = 0; index < output.length; index += 1) {
        output[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
    }

    return output;
}

function bytes_to_hex(bytes) {
    let output = '';

    for (const byte of bytes) {
        output += byte.toString(16).padStart(2, '0');
    }

    return output;
}

function normalize_atomic(value) {
    if (typeof value === 'bigint') {
        return value.toString();
    }

    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
        return BigInt(value).toString();
    }

    if (typeof value === 'string' && /^\d+$/.test(value)) {
        return value;
    }

    return '0';
}

function parse_json_input(value, name) {
    if (typeof value === 'string') {
        try {
            return JSON.parse(value);
        } catch (error) {
            throw new Error(`${name}: invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    if (!value || typeof value !== 'object') {
        throw new Error(`${name}: expected object or JSON string`);
    }

    return value;
}

function extract_transaction_public_key(transaction) {
    if (is_hex_64(transaction?.tx_pub_key)) {
        return transaction.tx_pub_key.toLowerCase();
    }

    if (Array.isArray(transaction?.extra_pub_keys) && is_hex_64(transaction.extra_pub_keys[0])) {
        return transaction.extra_pub_keys[0].toLowerCase();
    }

    const extra = transaction?.extra;
    let bytes;

    if (Array.isArray(extra)) {
        bytes = Uint8Array.from(extra);
    } else if (extra instanceof Uint8Array) {
        bytes = extra;
    } else if (typeof extra === 'string' && extra.length % 2 === 0 && /^[0-9a-fA-F]*$/.test(extra)) {
        bytes = hex_to_bytes(extra);
    } else {
        return null;
    }

    let offset = 0;

    while (offset < bytes.length) {
        const tag = bytes[offset];
        offset += 1;

        if (tag === 0x00) {
            continue;
        }

        if (tag === 0x01) {
            if (offset + 32 > bytes.length) {
                return null;
            }

            return bytes_to_hex(bytes.slice(offset, offset + 32));
        }

        if (tag === 0x02) {
            if (offset >= bytes.length) {
                return null;
            }

            const length = bytes[offset];
            offset += 1 + length;
            continue;
        }

        return null;
    }

    return null;
}

function get_output_target_key(output) {
    const candidates = [
        output?.target?.key,
        output?.target?.key_token,
        output?.target?.script?.key,
        output?.out_pub_key,
    ];

    return candidates.find(is_hex_64)?.toLowerCase() ?? null;
}

function classify_transaction_output(output) {
    const token_candidates = [
        output?.token_amount,
        output?.amount_token,
        output?.token_amount_atomic,
        output?.safex_token_amount,
        output?.target?.token_amount,
        output?.target?.amount_token,
        output?.target?.script?.token_amount,
        output?.data?.token_amount,
    ];
    const token_amount = token_candidates
        .map(normalize_atomic)
        .find((value) => value !== '0') ?? '0';
    const type_candidates = [
        output?.type,
        output?.output_type,
        output?.target?.type,
        output?.target?.output_type,
        output?.data?.type,
    ];
    const explicit_token = type_candidates.some((value) => (
        typeof value === 'string' && value.toLowerCase().includes('token')
    ));
    const has_token_key = typeof output?.target?.key_token === 'string';
    const asset_type = explicit_token || has_token_key || token_amount !== '0'
        ? 'token'
        : 'cash';

    return Object.freeze({
        asset_type,
        amount_atomic: asset_type === 'cash' ? normalize_atomic(output?.amount) : '0',
        token_amount: asset_type === 'token' ? token_amount : '0',
        target_key: get_output_target_key(output),
    });
}

function normalize_input(input, index) {
    const key = input?.key ?? input?.to_key ?? input ?? {};

    return Object.freeze({
        index,
        type: input?.type ?? (input?.key ? 'key' : 'unknown'),
        amount_atomic: normalize_atomic(key.amount ?? input?.amount),
        token_amount: normalize_atomic(key.token_amount ?? input?.token_amount),
        key_image: is_hex_64(key.k_image ?? key.key_image ?? input?.key_image)
            ? String(key.k_image ?? key.key_image ?? input.key_image).toLowerCase()
            : null,
        key_offsets: Array.isArray(key.key_offsets)
            ? key.key_offsets.map((value) => normalize_atomic(value))
            : [],
        raw: input,
    });
}

function parse_transaction(transaction_input, metadata = {}) {
    const envelope = parse_json_input(transaction_input, 'transaction');
    const transaction = typeof envelope.as_json === 'string'
        ? parse_json_input(envelope.as_json, 'transaction.as_json')
        : envelope.tx && typeof envelope.tx === 'object'
            ? envelope.tx
            : envelope;
    const outputs = Array.isArray(transaction.vout)
        ? transaction.vout.map((output, index) => Object.freeze({
            index,
            ...classify_transaction_output(output),
            raw: output,
        }))
        : [];
    const inputs = Array.isArray(transaction.vin)
        ? transaction.vin.map(normalize_input)
        : [];

    return Object.freeze({
        txid: metadata.txid ?? envelope.tx_hash ?? transaction.hash ?? null,
        version: Number(transaction.version ?? 1),
        unlock_time: normalize_atomic(transaction.unlock_time ?? 0),
        transaction_public_key: extract_transaction_public_key(transaction),
        inputs,
        outputs,
        extra: transaction.extra ?? null,
        block_height: metadata.block_height ?? envelope.block_height ?? null,
        block_timestamp: metadata.block_timestamp ?? envelope.block_timestamp ?? null,
        in_pool: metadata.in_pool ?? envelope.in_pool ?? null,
        raw: transaction,
    });
}

function detect_owned_outputs({
    transaction,
    public_spend_key,
    private_view_key,
    private_spend_key = null,
}) {
    const parsed = transaction?.outputs && transaction?.raw
        ? transaction
        : parse_transaction(transaction);
    const transaction_public_key = parsed.transaction_public_key;

    if (!is_hex_64(transaction_public_key)) {
        return [];
    }

    const derivation = cn.generate_key_derivation(
        transaction_public_key,
        private_view_key
    ).toLowerCase();
    const hits = [];

    for (const output of parsed.outputs) {
        if (!is_hex_64(output.target_key)) {
            continue;
        }

        const expected_public_key = cn.derive_public_key(
            derivation,
            output.index,
            public_spend_key
        ).toLowerCase();

        if (expected_public_key !== output.target_key) {
            continue;
        }

        let private_output_key = null;
        let key_image = null;

        if (private_spend_key) {
            private_output_key = cn.derive_secret_key(
                derivation,
                output.index,
                private_spend_key
            ).toLowerCase();
            key_image = cn.generate_key_image(
                expected_public_key,
                private_output_key
            ).toLowerCase();
        }

        hits.push(Object.freeze({
            txid: parsed.txid,
            output_index: output.index,
            asset_type: output.asset_type,
            amount_atomic: output.amount_atomic,
            token_amount: output.token_amount,
            transaction_public_key,
            target_key: output.target_key,
            derivation,
            public_output_key: expected_public_key,
            private_output_key,
            key_image,
            block_height: parsed.block_height,
            block_timestamp: parsed.block_timestamp,
        }));
    }

    return hits;
}

export {
    parse_transaction,
    extract_transaction_public_key,
    classify_transaction_output,
    get_output_target_key,
    detect_owned_outputs,
};
