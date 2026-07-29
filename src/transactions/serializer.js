import cn from '../crypto/cnutil_signing.js';
import {
    get_input_variant_tag,
    get_output_variant_tag,
    normalize_asset_amounts,
} from './asset_types.js';

function tx_debug_enabled() {
    return process.env.TX_DEBUG === '1';
}

function tx_log(label, value) {
    if (!tx_debug_enabled()) {
        return;
    }

    if (typeof value === 'string') {
        console.log(`[tx_debug] ${label}: ${value}`);
        return;
    }

    console.log(`[tx_debug] ${label}: ${JSON.stringify(value, null, 2)}`);
}

function ensure_32_byte_hex(hex, name) {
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

function encode_varint(value) {
    let n = typeof value === 'bigint' ? value : BigInt(value);

    if (n < 0n) {
        throw new Error('encode_varint: negative values are not supported');
    }

    let out = '';

    while (n >= 0x80n) {
        out += Number((n & 0x7fn) | 0x80n).toString(16).padStart(2, '0');
        n >>= 7n;
    }

    out += Number(n).toString(16).padStart(2, '0');
    return out;
}

function build_extra_with_tx_pub_key(tx_pub_key_hex) {
    const pub = ensure_32_byte_hex(tx_pub_key_hex, 'tx_pub_key_hex');
    return `01${pub}`;
}

function absolute_to_relative_offsets(offsets) {
    if (!Array.isArray(offsets)) {
        throw new Error('absolute_to_relative_offsets: expected array');
    }

    if (offsets.length === 0) {
        return [];
    }

    const absolute = offsets.map((value, index) => to_bigint(value, `offsets[${index}]`));

    for (let i = 1; i < absolute.length; i += 1) {
        if (absolute[i] < absolute[i - 1]) {
            throw new Error('absolute_to_relative_offsets: offsets must be sorted ascending');
        }
    }

    const relative = [absolute[0]];

    for (let i = 1; i < absolute.length; i += 1) {
        relative.push(absolute[i] - absolute[i - 1]);
    }

    return relative;
}

function serialize_input_v1(input) {
    const normalized = normalize_asset_amounts(input, 'input');
    const serialized_amount = normalized.asset_type === 'token'
        ? normalized.token_amount
        : normalized.amount;
    const tag = get_input_variant_tag(normalized.asset_type);
    const key_image = ensure_32_byte_hex(
        input.keyImage ?? input.key_image,
        'input.keyImage',
    );
    const absolute_offsets = Array.isArray(input.keyOffsets ?? input.key_offsets)
        ? input.keyOffsets ?? input.key_offsets
        : [];
    const relative_offsets = absolute_to_relative_offsets(absolute_offsets);
    const offsets_hex = `${encode_varint(relative_offsets.length)}${relative_offsets.map((value) => encode_varint(value)).join('')}`;

    return `${tag}${encode_varint(serialized_amount)}${offsets_hex}${key_image}`;
}

function serialize_output_v1(output) {
    const normalized = normalize_asset_amounts(output, 'output');
    const out_pub_key = ensure_32_byte_hex(
        output.outPubKey ?? output.out_pub_key,
        'output.outPubKey',
    );
    const tag = get_output_variant_tag(normalized.asset_type);

    return `${encode_varint(normalized.amount)}${encode_varint(normalized.token_amount)}${tag}${out_pub_key}`;
}

function normalize_extra_hex(extra_hex) {
    if (extra_hex == null) {
        return '';
    }

    if (typeof extra_hex !== 'string' || extra_hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(extra_hex)) {
        throw new Error('extraHex: expected even-length hex string');
    }

    return extra_hex.toLowerCase();
}

function serialize_tx_prefix_v1({
                                    version,
                                    unlock_time,
                                    inputs,
                                    outputs,
                                    extraHex,
                                }) {
    const tx_version = encode_varint(BigInt(version));
    const tx_unlock_time = encode_varint(BigInt(unlock_time));

    const vin = Array.isArray(inputs) ? inputs : [];
    const vout = Array.isArray(outputs) ? outputs : [];
    const extra_hex = normalize_extra_hex(extraHex);

    tx_log('serialize_tx_prefix_v1.version', tx_version);
    tx_log('serialize_tx_prefix_v1.unlock_time', tx_unlock_time);
    tx_log('serialize_tx_prefix_v1.vin_count', String(vin.length));
    tx_log('serialize_tx_prefix_v1.vout_count', String(vout.length));
    tx_log('serialize_tx_prefix_v1.extra_hex', extra_hex);

    const vin_hex = `${encode_varint(vin.length)}${vin.map((input, index) => {
        tx_log(`serialize_tx_prefix_v1.vin[${index}]`, {
            amount: input.amount?.toString?.() ?? String(input.amount),
            keyImage: input.keyImage,
            keyOffsets: input.keyOffsets,
        });
        return serialize_input_v1(input);
    }).join('')}`;

    const vout_hex = `${encode_varint(vout.length)}${vout.map((output, index) => {
        tx_log(`serialize_tx_prefix_v1.vout[${index}]`, {
            amount: output.amount?.toString?.() ?? String(output.amount),
            tokenAmount: output.tokenAmount?.toString?.() ?? String(output.tokenAmount ?? 0),
            outPubKey: output.outPubKey,
        });
        return serialize_output_v1(output);
    }).join('')}`;

    const extra_len_hex = encode_varint(extra_hex.length / 2);
    const prefix_hex = `${tx_version}${tx_unlock_time}${vin_hex}${vout_hex}${extra_len_hex}${extra_hex}`;
    const prefix_hash = cn.cn_fast_hash(prefix_hex);

    tx_log('serialize_tx_prefix_v1.prefix_hex_len', String(prefix_hex.length));
    tx_log('serialize_tx_prefix_v1.prefix_hash', prefix_hash);

    return {
        prefixHex: prefix_hex,
        prefixHash: prefix_hash,
    };
}

function serialize_signatures_v1(signatures) {
    const by_input = Array.isArray(signatures) ? signatures : [];
    let hex = '';

    tx_log('serialize_signatures_v1.input_count', String(by_input.length));

    for (let input_index = 0; input_index < by_input.length; input_index += 1) {
        const ring = by_input[input_index];

        if (!Array.isArray(ring) || ring.length === 0) {
            throw new Error('serialize_signatures_v1: each input must have a non-empty ring signature array');
        }

        tx_log(`serialize_signatures_v1.input[${input_index}]`, {
            ring_size: ring.length,
            pairs: ring.map((item) => ({
                c: item.c,
                r: item.r,
            })),
        });

        for (let ring_index = 0; ring_index < ring.length; ring_index += 1) {
            const c = ensure_32_byte_hex(ring[ring_index].c, `signatures[${input_index}][${ring_index}].c`);
            const r = ensure_32_byte_hex(ring[ring_index].r, `signatures[${input_index}][${ring_index}].r`);
            hex += `${c}${r}`;
        }
    }

    tx_log('serialize_signatures_v1.hex_len', String(hex.length));
    return hex;
}

export {
    build_extra_with_tx_pub_key,
    serialize_input_v1,
    serialize_output_v1,
    serialize_tx_prefix_v1,
    serialize_signatures_v1,
};