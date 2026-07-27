// src/prepare/calculate_fee.js

function to_bigint(value, name) {
    try {
        return typeof value === 'bigint' ? value : BigInt(value);
    } catch {
        throw new Error(`${name}: invalid bigint-like value`);
    }
}

function quantize_up(value, quantization_mask) {
    const normalized_value = to_bigint(value, 'value');
    const normalized_mask = to_bigint(quantization_mask, 'quantization_mask');

    if (normalized_mask <= 0n) {
        return normalized_value;
    }

    const remainder = normalized_value % normalized_mask;

    if (remainder === 0n) {
        return normalized_value;
    }

    return normalized_value + (normalized_mask - remainder);
}

function calculate_fee({
                           blob_size,
                           fee_per_kb,
                           quantization_mask = 1n,
                       }) {
    const normalized_blob_size = to_bigint(blob_size, 'blob_size');
    const normalized_fee_per_kb = to_bigint(fee_per_kb, 'fee_per_kb');
    const normalized_quantization_mask = to_bigint(quantization_mask, 'quantization_mask');

    if (normalized_blob_size < 0n) {
        throw new Error('blob_size: must be >= 0');
    }

    if (normalized_fee_per_kb < 0n) {
        throw new Error('fee_per_kb: must be >= 0');
    }

    const kb_count = normalized_blob_size === 0n
        ? 1n
        : (normalized_blob_size + 1023n) / 1024n;

    const raw_fee = kb_count * normalized_fee_per_kb;
    return quantize_up(raw_fee, normalized_quantization_mask);
}

export {
    calculate_fee,
    quantize_up,
};