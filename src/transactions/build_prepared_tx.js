import cn from '../crypto/cnutil_signing.js';
import {
    build_extra_with_tx_pub_key,
    serialize_tx_prefix_v1,
    serialize_signatures_v1,
} from './serializer.js';
import { generate_ring_signature_v1, trace_verify_ring_signature_v1 } from './ring_signature.js';
import { derive_tx_output_keys } from './derive_tx_output_keys.js';
import {
    assert_asset_conservation,
    build_input_json_variant,
    build_output_json_target,
    normalize_asset_amounts,
} from './asset_types.js';
import {
    DEFAULT_MIXIN,
    assert_ring_size_matches_mixin,
    mixin_to_ring_size,
    normalize_mixin,
} from './mixin.js';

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

function normalize_input(input, index, mixin) {
    if (!input || typeof input !== 'object') {
        throw new Error(`inputs[${index}]: expected object`);
    }

    if (!Array.isArray(input.ring_pubs)) {
        throw new Error(`inputs[${index}].ring_pubs: expected array`);
    }

    const ring_size = assert_ring_size_matches_mixin(
        input.ring_pubs.length,
        mixin,
        `inputs[${index}].ring_pubs.length`
    );

    if (!Number.isInteger(input.real_index) || input.real_index < 0 || input.real_index >= input.ring_pubs.length) {
        throw new Error(`inputs[${index}].real_index: out of range`);
    }

    const key_offsets = (input.key_offsets || []).map((v, offset_index) => {
        try {
            return BigInt(v).toString();
        } catch {
            throw new Error(`inputs[${index}].key_offsets[${offset_index}]: invalid bigint-like value`);
        }
    });

    if (key_offsets.length !== ring_size) {
        throw new Error(
            `inputs[${index}].key_offsets: expected ${ring_size} offsets for mixin ${mixin}, received ${key_offsets.length}`
        );
    }

    const asset = normalize_asset_amounts({
        asset_type: input.asset_type ?? input.assetType,
        amount: input.amount ?? 0,
        token_amount: input.token_amount ?? input.tokenAmount ?? 0,
    }, `inputs[${index}]`);

    return {
        assetType: asset.asset_type,
        amount: asset.amount,
        tokenAmount: asset.token_amount,
        keyImage: assert_hex_32(input.key_image, `inputs[${index}].key_image`),
        keyOffsets: key_offsets,
        ring_pubs: input.ring_pubs.map((pub, ring_index) => assert_hex_32(pub, `inputs[${index}].ring_pubs[${ring_index}]`)),
        real_index: input.real_index,
        x_real: assert_hex_32(input.x_real, `inputs[${index}].x_real`),
    };
}

function normalize_output(output, index) {
    if (!output || typeof output !== 'object') {
        throw new Error(`outputs[${index}]: expected object`);
    }

    const asset = normalize_asset_amounts({
        asset_type: output.asset_type ?? output.assetType,
        amount: output.amount ?? 0,
        token_amount: output.token_amount ?? output.tokenAmount ?? 0,
    }, `outputs[${index}]`);
    const amount = asset.amount;
    const token_amount = asset.token_amount;

    const has_direct_key = typeof output.out_pub_key === 'string' && output.out_pub_key.length > 0;
    const has_recipient_keys =
        typeof output.recipient_spend_pub === 'string' &&
        typeof output.recipient_view_pub === 'string';

    if (!has_direct_key && !has_recipient_keys) {
        throw new Error(
            `outputs[${index}]: expected either out_pub_key or recipient_spend_pub+recipient_view_pub`
        );
    }

    return {
        asset_type: asset.asset_type,
        amount,
        token_amount,
        out_pub_key: has_direct_key
            ? assert_hex_32(output.out_pub_key, `outputs[${index}].out_pub_key`)
            : null,
        recipient_spend_pub: has_recipient_keys
            ? assert_hex_32(output.recipient_spend_pub, `outputs[${index}].recipient_spend_pub`)
            : null,
        recipient_view_pub: has_recipient_keys
            ? assert_hex_32(output.recipient_view_pub, `outputs[${index}].recipient_view_pub`)
            : null,
        is_change: Boolean(output.is_change),
    };
}

function normalize_prepared_spend(prepared_spend) {
    if (!prepared_spend || typeof prepared_spend !== 'object') {
        throw new Error('prepared_spend: expected object');
    }

    if (!Array.isArray(prepared_spend.inputs) || prepared_spend.inputs.length === 0) {
        throw new Error('prepared_spend.inputs: expected non-empty array');
    }

    if (!Array.isArray(prepared_spend.outputs) || prepared_spend.outputs.length === 0) {
        throw new Error('prepared_spend.outputs: expected non-empty array');
    }

    const mixin = normalize_mixin(prepared_spend.mixin ?? DEFAULT_MIXIN);
    const ring_size = mixin_to_ring_size(mixin);

    return {
        version: prepared_spend.version ?? 1,
        mixin,
        ring_size,
        unlock_time: prepared_spend.unlock_time ?? 0,
        extra_hex: typeof prepared_spend.extra_hex === 'string' ? prepared_spend.extra_hex.toLowerCase() : '',
        expected_fee: prepared_spend.fee === undefined || prepared_spend.fee === null
            ? null
            : to_bigint(prepared_spend.fee, 'prepared_spend.fee'),
        tx_pub_key: prepared_spend.tx_pub_key
            ? assert_hex_32(prepared_spend.tx_pub_key, 'prepared_spend.tx_pub_key')
            : null,
        tx_sec_key: prepared_spend.tx_sec_key
            ? assert_hex_32(prepared_spend.tx_sec_key, 'prepared_spend.tx_sec_key')
            : null,
        inputs: prepared_spend.inputs.map((input, index) => normalize_input(input, index, mixin)),
        outputs: prepared_spend.outputs.map(normalize_output),
    };
}

function resolve_tx_keypair(normalized) {
    if (normalized.tx_sec_key) {
        const derived_tx_pub_key = cn.sec_key_to_pub(normalized.tx_sec_key);

        if (normalized.tx_pub_key && normalized.tx_pub_key !== derived_tx_pub_key) {
            throw new Error('prepared_spend tx key mismatch: tx_pub_key does not match tx_sec_key');
        }

        return {
            tx_sec_key: normalized.tx_sec_key,
            tx_pub_key: derived_tx_pub_key,
        };
    }

    if (normalized.tx_pub_key) {
        const outputs_need_derivation = normalized.outputs.some((output) => output.out_pub_key === null);

        if (outputs_need_derivation) {
            throw new Error('prepared_spend.tx_pub_key provided without tx_sec_key, but derived outputs require tx_sec_key');
        }

        return {
            tx_sec_key: null,
            tx_pub_key: normalized.tx_pub_key,
        };
    }

    const tx_sec_key = cn.random_scalar();

    return {
        tx_sec_key,
        tx_pub_key: cn.sec_key_to_pub(tx_sec_key),
    };
}

function validate_real_input_members(normalized_inputs) {
    normalized_inputs.forEach((input, input_index) => {
        const expected_real_pub = cn.sec_key_to_pub(input.x_real);
        const actual_real_pub = input.ring_pubs[input.real_index];

        tx_log(`input[${input_index}].expected_real_pub`, expected_real_pub);
        tx_log(`input[${input_index}].actual_real_pub`, actual_real_pub);

        if (expected_real_pub !== actual_real_pub) {
            throw new Error(`inputs[${input_index}]: x_real does not match ring_pubs[real_index]`);
        }
    });
}

function materialize_outputs(normalized, tx_sec_key) {
    const all_have_direct_keys = normalized.outputs.every((output) => output.out_pub_key !== null);

    if (all_have_direct_keys) {
        return normalized.outputs.map((output) => ({
            assetType: output.asset_type,
            amount: output.amount,
            tokenAmount: output.token_amount,
            outPubKey: output.out_pub_key,
            recipient_spend_pub: output.recipient_spend_pub,
            recipient_view_pub: output.recipient_view_pub,
            is_change: output.is_change,
        }));
    }

    if (!tx_sec_key) {
        throw new Error('materialize_outputs: tx_sec_key required when deriving output keys');
    }

    const derived_outputs = derive_tx_output_keys({
        tx_sec_key,
        outputs: normalized.outputs.map((output) => ({
            amount: output.amount,
            token_amount: output.token_amount,
            recipient_spend_pub: output.recipient_spend_pub,
            recipient_view_pub: output.recipient_view_pub,
            is_change: output.is_change,
        })),
    });

    return derived_outputs.map((output, output_index) => ({
        assetType: normalized.outputs[output_index].asset_type,
        amount: BigInt(output.amount),
        tokenAmount: BigInt(output.token_amount),
        outPubKey: output.out_pub_key,
        recipient_spend_pub: output.recipient_spend_pub,
        recipient_view_pub: output.recipient_view_pub,
        is_change: output.is_change,
        derivation: output.derivation,
        output_index: output.output_index,
    }));
}

function summarize_input_for_log(input, input_index) {
    return {
        input_index,
        amount: input.amount.toString(),
        key_image: input.keyImage,
        key_offsets: input.keyOffsets,
        ring_size: input.ring_pubs.length,
        real_index: input.real_index,
        x_real: input.x_real,
        expected_real_pub: cn.sec_key_to_pub(input.x_real),
        actual_real_pub: input.ring_pubs[input.real_index],
    };
}

function summarize_output_for_log(output, output_index) {
    return {
        output_index,
        amount: output.amount.toString(),
        token_amount: output.tokenAmount.toString(),
        out_pub_key: output.outPubKey,
        recipient_spend_pub: output.recipient_spend_pub ?? null,
        recipient_view_pub: output.recipient_view_pub ?? null,
        is_change: output.is_change,
        derivation: output.derivation ?? null,
        output_index_in_tx: output.output_index ?? null,
    };
}

function build_vin_debug_rows(normalized_inputs) {
    return normalized_inputs.map((input, input_index) => ({
        input_index,
        amount: input.amount.toString(),
        key_image: input.keyImage,
        serialized_key_offsets: input.keyOffsets,
        ring_size: input.ring_pubs.length,
        real_index: input.real_index,
        expected_real_pub: cn.sec_key_to_pub(input.x_real),
        actual_real_pub: input.ring_pubs[input.real_index],
    }));
}

function build_ring_member_debug_rows(normalized_inputs) {
    return normalized_inputs.map((input, input_index) => ({
        input_index,
        key_image: input.keyImage,
        real_index: input.real_index,
        ring_members: input.ring_pubs.map((pub, ring_index) => ({
            ring_index,
            pub,
            is_real: ring_index === input.real_index,
        })),
    }));
}

function build_signature_alignment_rows(normalized_inputs, signatures, prefix_hash) {
    return normalized_inputs.map((input, input_index) => {
        const sig_pairs = Array.isArray(signatures[input_index]) ? signatures[input_index] : [];
        const verify_ok = sig_pairs.length > 0
            ? trace_verify_ring_signature_v1(
                prefix_hash,
                input.ring_pubs,
                input.keyImage,
                sig_pairs
            )
            : false;

        return {
            input_index,
            key_image: input.keyImage,
            ring_size: input.ring_pubs.length,
            signature_pair_count: sig_pairs.length,
            real_index: input.real_index,
            expected_real_pub: cn.sec_key_to_pub(input.x_real),
            actual_real_pub: input.ring_pubs[input.real_index],
            verify_ok,
            signature_pairs: sig_pairs.map((pair, ring_index) => ({
                ring_index,
                c: pair.c,
                r: pair.r,
            })),
        };
    });
}

function log_multi_input_context({
                                     normalized,
                                     outputs,
                                     extra_hex,
                                     prefix_hex,
                                     prefix_hash,
                                     signatures,
                                 }) {
    tx_log('build_prepared_tx.multi_input', normalized.inputs.length > 1);

    tx_log('build_prepared_tx.serialized_vin_order', build_vin_debug_rows(normalized.inputs));
    tx_log('build_prepared_tx.per_input_ring_member_order', build_ring_member_debug_rows(normalized.inputs));
    tx_log(
        'build_prepared_tx.per_input_prefix_context',
        normalized.inputs.map((input, input_index) => ({
            input_index,
            shared_prefix_hash: prefix_hash,
            shared_prefix_hex_len: String(prefix_hex.length),
            tx_version: normalized.version,
            unlock_time: normalized.unlock_time,
            vin_count: normalized.inputs.length,
            vout_count: outputs.length,
            extra_hex,
            key_image: input.keyImage,
            serialized_key_offsets: input.keyOffsets,
            real_index: input.real_index,
            real_pub: input.ring_pubs[input.real_index],
        }))
    );

    if (Array.isArray(signatures) && signatures.length > 0) {
        tx_log(
            'build_prepared_tx.signature_to_input_alignment',
            build_signature_alignment_rows(normalized.inputs, signatures, prefix_hash)
        );
    }
}

function derive_tx_hash(raw_tx_hex) {
    if (typeof cn.cn_fast_hash !== 'function') {
        return null;
    }

    return cn.cn_fast_hash(raw_tx_hex);
}

function build_prepared_tx(prepared_spend) {
    const normalized = normalize_prepared_spend(prepared_spend);

    normalized.inputs.sort((left, right) => {
        // Fixed-length lowercase hex preserves the underlying bytewise order.
        if (left.keyImage === right.keyImage) return 0;
        return left.keyImage > right.keyImage ? -1 : 1;
    });

    tx_log(
        'normalized.inputs',
        normalized.inputs.map((input, input_index) => summarize_input_for_log(input, input_index))
    );

    tx_log(
        'normalized.outputs',
        normalized.outputs.map((output, output_index) => ({
            output_index,
            amount: output.amount.toString(),
            token_amount: output.token_amount.toString(),
            out_pub_key: output.out_pub_key,
            recipient_spend_pub: output.recipient_spend_pub,
            recipient_view_pub: output.recipient_view_pub,
            is_change: output.is_change,
        }))
    );

    validate_real_input_members(normalized.inputs);

    const { tx_sec_key, tx_pub_key } = resolve_tx_keypair(normalized);

    const extra_hex = normalized.extra_hex && normalized.extra_hex.length > 0
        ? normalized.extra_hex
        : build_extra_with_tx_pub_key(tx_pub_key);

    tx_log('tx_sec_key', tx_sec_key ?? null);
    tx_log('tx_pub_key', tx_pub_key);
    tx_log('extra_hex', extra_hex);

    const outputs = materialize_outputs(normalized, tx_sec_key);

    tx_log(
        'materialized.outputs',
        outputs.map((output, output_index) => summarize_output_for_log(output, output_index))
    );

    const conservation = assert_asset_conservation({
        inputs: normalized.inputs,
        outputs,
        expected_fee: normalized.expected_fee,
    });

    const prefix_input_rows = normalized.inputs.map((input) => ({
        assetType: input.assetType,
        amount: input.amount,
        tokenAmount: input.tokenAmount,
        keyImage: input.keyImage,
        keyOffsets: input.keyOffsets,
    }));

    tx_log(
        'build_prepared_tx.prefix_inputs',
        prefix_input_rows.map((input, input_index) => ({
            input_index,
            amount: input.amount.toString(),
            key_image: input.keyImage,
            key_offsets: input.keyOffsets,
        }))
    );

    const { prefixHex, prefixHash } = serialize_tx_prefix_v1({
        version: normalized.version,
        unlock_time: normalized.unlock_time,
        inputs: prefix_input_rows,
        outputs,
        extraHex: extra_hex,
    });

    tx_log('prefix_hex', prefixHex);
    tx_log('prefix_hex_len', String(prefixHex.length));
    tx_log('prefix_hash', prefixHash);

    log_multi_input_context({
        normalized,
        outputs,
        extra_hex,
        prefix_hex: prefixHex,
        prefix_hash: prefixHash,
        signatures: [],
    });

    const signatures = normalized.inputs.map((input, input_index) => {
        tx_log(`build_prepared_tx.signing_input[${input_index}]`, {
            input_index,
            amount: input.amount.toString(),
            key_image: input.keyImage,
            key_offsets: input.keyOffsets,
            ring_size: input.ring_pubs.length,
            real_index: input.real_index,
            expected_real_pub: cn.sec_key_to_pub(input.x_real),
            actual_real_pub: input.ring_pubs[input.real_index],
            prefix_hash: prefixHash,
        });

        tx_log(
            `build_prepared_tx.signing_input[${input_index}].ring_member_order`,
            input.ring_pubs.map((pub, ring_index) => ({
                ring_index,
                pub,
                is_real: ring_index === input.real_index,
            }))
        );

        const sig_pairs = generate_ring_signature_v1(
            prefixHash,
            input.ring_pubs,
            input.keyImage,
            input.real_index,
            input.x_real
        );

        const verify_ok = trace_verify_ring_signature_v1(
            prefixHash,
            input.ring_pubs,
            input.keyImage,
            sig_pairs
        );

        tx_log(`build_prepared_tx.signing_input[${input_index}].sig_pairs`, sig_pairs);
        tx_log(`build_prepared_tx.signing_input[${input_index}].verify_ok`, verify_ok);

        if (!verify_ok) {
            throw new Error(`input[${input_index}]: generated signature failed verification`);
        }

        return sig_pairs;
    });

    tx_log('signatures', signatures);

    log_multi_input_context({
        normalized,
        outputs,
        extra_hex,
        prefix_hex: prefixHex,
        prefix_hash: prefixHash,
        signatures,
    });

    const signaturesHex = serialize_signatures_v1(signatures);
    const raw_tx_hex = `${prefixHex}${signaturesHex}`;
    const tx_hash = derive_tx_hash(raw_tx_hex);

    tx_log('signatures_hex', signaturesHex);
    tx_log('signatures_hex_len', String(signaturesHex.length));
    tx_log('raw_tx_hex', raw_tx_hex);
    tx_log('raw_tx_hex_len', String(raw_tx_hex.length));
    tx_log('tx_hash', tx_hash ?? null);

    return {
        mixin: normalized.mixin,
        ring_size: normalized.ring_size,
        tx_pub_key,
        tx_sec_key,
        tx_hash,
        extra_hex,
        prefix_hex: prefixHex,
        prefix_hash: prefixHash,
        signatures,
        signatures_hex: signaturesHex,
        raw_tx_hex,
        conservation: {
            cash_inputs: conservation.cash_inputs.toString(),
            cash_outputs: conservation.cash_outputs.toString(),
            token_inputs: conservation.token_inputs.toString(),
            token_outputs: conservation.token_outputs.toString(),
            fee: conservation.fee.toString(),
        },
        tx_json: {
            version: normalized.version,
            mixin: normalized.mixin,
            ring_size: normalized.ring_size,
            unlock_time: normalized.unlock_time,
            extra_hex,
            tx_pub_key,
            tx_hash,
            vin: normalized.inputs.map((input) => ({
                asset_type: input.assetType,
                amount: input.amount.toString(),
                token_amount: input.tokenAmount.toString(),
                key_offsets: input.keyOffsets,
                k_image: input.keyImage,
                ring_pubs: input.ring_pubs,
                real_index: input.real_index,
                ...build_input_json_variant(input),
            })),
            vout: outputs.map((output) => ({
                amount: output.amount.toString(),
                token_amount: output.tokenAmount.toString(),
                asset_type: output.assetType,
                target: build_output_json_target(output),
                recipient_spend_pub: output.recipient_spend_pub,
                recipient_view_pub: output.recipient_view_pub,
                is_change: output.is_change,
                derivation: output.derivation ?? null,
                output_index: output.output_index ?? null,
            })),
        },
    };
}

export {
    build_prepared_tx,
    normalize_prepared_spend,
};