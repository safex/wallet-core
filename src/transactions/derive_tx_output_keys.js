import cn from '../crypto/cnutil_signing.js';

function assert_hex_32(hex, name) {
    if (typeof hex !== 'string' || !/^[0-9a-fA-F]{64}$/.test(hex)) {
        throw new Error(`${name}: expected 32-byte hex`);
    }

    return hex.toLowerCase();
}

function to_bigint(value, name) {
    try {
        return typeof value === 'bigint' ? value : BigInt(value);
    } catch {
        throw new Error(`${name}: invalid bigint-like value`);
    }
}

function normalize_output_descriptor(output, index) {
    if (!output || typeof output !== 'object') {
        throw new Error(`outputs[${index}]: expected object`);
    }

    return {
        amount: to_bigint(output.amount, `outputs[${index}].amount`),
        token_amount: to_bigint(output.token_amount ?? 0, `outputs[${index}].token_amount`),
        recipient_spend_pub: assert_hex_32(
            output.recipient_spend_pub,
            `outputs[${index}].recipient_spend_pub`
        ),
        recipient_view_pub: assert_hex_32(
            output.recipient_view_pub,
            `outputs[${index}].recipient_view_pub`
        ),
        is_change: Boolean(output.is_change),
    };
}

function derive_tx_output_key({
                                  tx_sec_key,
                                  recipient_spend_pub,
                                  recipient_view_pub,
                                  output_index,
                              }) {
    const normalized_tx_sec_key = assert_hex_32(tx_sec_key, 'tx_sec_key');
    const normalized_recipient_spend_pub = assert_hex_32(recipient_spend_pub, 'recipient_spend_pub');
    const normalized_recipient_view_pub = assert_hex_32(recipient_view_pub, 'recipient_view_pub');

    if (!Number.isInteger(output_index) || output_index < 0) {
        throw new Error('output_index: expected non-negative integer');
    }

    const derivation = cn.generate_key_derivation(
        normalized_recipient_view_pub,
        normalized_tx_sec_key
    );

    const out_pub_key = cn.derive_public_key(
        derivation,
        output_index,
        normalized_recipient_spend_pub
    );

    return {
        derivation,
        out_pub_key,
    };
}

function derive_tx_output_keys({
                                   tx_sec_key,
                                   outputs,
                               }) {
    const normalized_tx_sec_key = assert_hex_32(tx_sec_key, 'tx_sec_key');

    if (!Array.isArray(outputs) || outputs.length === 0) {
        throw new Error('outputs: expected non-empty array');
    }

    const normalized_outputs = outputs.map(normalize_output_descriptor);

    return normalized_outputs.map((output, index) => {
        const derived = derive_tx_output_key({
            tx_sec_key: normalized_tx_sec_key,
            recipient_spend_pub: output.recipient_spend_pub,
            recipient_view_pub: output.recipient_view_pub,
            output_index: index,
        });

        return {
            amount: output.amount.toString(),
            token_amount: output.token_amount.toString(),
            recipient_spend_pub: output.recipient_spend_pub,
            recipient_view_pub: output.recipient_view_pub,
            is_change: output.is_change,
            output_index: index,
            derivation: derived.derivation,
            out_pub_key: derived.out_pub_key,
        };
    });
}

export {
    derive_tx_output_key,
    derive_tx_output_keys,
};