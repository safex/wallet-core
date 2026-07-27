import cn from '../crypto/cnutil_signing.js';

const ring_debug_enabled = process.env.RING_DEBUG === '1';

function ring_log(label, value) {
    if (!ring_debug_enabled) return;
    console.log(`[ring_debug] ${label}:`, value);
}

function ensure_scalar_hex(hex, name) {
    if (typeof hex !== 'string' || !/^[0-9a-fA-F]{64}$/.test(hex)) {
        throw new Error(`${name}: expected 32-byte hex`);
    }
    return hex.toLowerCase();
}

function normalize_ring_pubs(ring_pubs) {
    if (!Array.isArray(ring_pubs) || ring_pubs.length < 2) {
        throw new Error('ring_pubs: expected at least 2 ring members');
    }

    return ring_pubs.map((pub, idx) => {
        if (typeof pub !== 'string' || !/^[0-9a-fA-F]{64}$/.test(pub)) {
            throw new Error(`ring_pubs[${idx}]: expected 32-byte hex`);
        }
        return pub.toLowerCase();
    });
}

function normalize_sig_pairs(sig_pairs, ring_size) {
    if (!Array.isArray(sig_pairs) || sig_pairs.length !== ring_size) {
        throw new Error('sig_pairs: size mismatch');
    }

    return sig_pairs.map((item, idx) => ({
        c: ensure_scalar_hex(item?.c, `sig_pairs[${idx}].c`),
        r: ensure_scalar_hex(item?.r, `sig_pairs[${idx}].r`),
    }));
}

function generate_ring_signature_v1(prefix_hash_hex, ring_pubs, key_image_hex, real_index, x_real_hex) {
    const prefix_hash = ensure_scalar_hex(prefix_hash_hex, 'prefix_hash_hex');
    const normalized_ring_pubs = normalize_ring_pubs(ring_pubs);
    const key_image = ensure_scalar_hex(key_image_hex, 'key_image_hex');
    const x_real = ensure_scalar_hex(x_real_hex, 'x_real_hex');

    if (!cn.sc_check(x_real)) {
        throw new Error('x_real_hex: invalid scalar');
    }

    if (!Number.isInteger(real_index) || real_index < 0 || real_index >= normalized_ring_pubs.length) {
        throw new Error('real_index: out of range');
    }

    const expected_real_pub = cn.sec_key_to_pub(x_real);
    const actual_real_pub = normalized_ring_pubs[real_index];

    ring_log('prefix_hash', prefix_hash);
    ring_log('key_image', key_image);
    ring_log('real_index', real_index);
    ring_log('ring_pubs', normalized_ring_pubs);
    ring_log('expected_real_pub', expected_real_pub);
    ring_log('actual_real_pub', actual_real_pub);

    if (expected_real_pub !== actual_real_pub) {
        throw new Error('generate_ring_signature_v1: x_real does not match ring_pubs[real_index]');
    }

    const pub_precomputes = normalized_ring_pubs.map((pub) => cn.precompute_ring_pub(pub));
    const key_image_precomp = cn.precompute_key_image(key_image);
    const ring_size = normalized_ring_pubs.length;
    const zero_scalar = '0'.repeat(64);

    try {
        const c = new Array(ring_size);
        const r = new Array(ring_size);
        const l_hex_list = new Array(ring_size);
        const r_hex_list = new Array(ring_size);

        const q_real = cn.random_scalar();
        ring_log('q_real', q_real);

        for (let i = 0; i < ring_size; i += 1) {
            if (i === real_index) {
                continue;
            }

            c[i] = cn.random_scalar();
            r[i] = cn.random_scalar();

            ring_log(`c[${i}]`, c[i]);
            ring_log(`r[${i}]`, r[i]);

            const step_out = cn.compute_lsag_step(
                pub_precomputes[i],
                key_image_precomp,
                c[i],
                r[i]
            );

            l_hex_list[i] = step_out.l_hex;
            r_hex_list[i] = step_out.r_hex;

            ring_log(`step[${i}].l_hex`, step_out.l_hex);
            ring_log(`step[${i}].r_hex`, step_out.r_hex);
        }

        const real_step = cn.compute_real_lsag_step(pub_precomputes[real_index], q_real);
        l_hex_list[real_index] = real_step.l_hex;
        r_hex_list[real_index] = real_step.r_hex;

        ring_log(`step[${real_index}].l_hex`, real_step.l_hex);
        ring_log(`step[${real_index}].r_hex`, real_step.r_hex);

        const challenge = cn.compute_ring_challenge(prefix_hash, l_hex_list, r_hex_list);
        ring_log('challenge', challenge);

        let fake_c_sum = zero_scalar;
        for (let i = 0; i < ring_size; i += 1) {
            if (i === real_index) {
                continue;
            }
            fake_c_sum = cn.sc_add(fake_c_sum, c[i]);
        }

        ring_log('fake_c_sum', fake_c_sum);

        c[real_index] = cn.sc_sub(challenge, fake_c_sum);
        r[real_index] = cn.sc_mulsub(c[real_index], x_real, q_real);

        ring_log(`c[${real_index}]`, c[real_index]);
        ring_log(`r[${real_index}]`, r[real_index]);

        const sig_pairs = normalized_ring_pubs.map((_, idx) => ({
            c: c[idx],
            r: r[idx],
        }));

        ring_log('sig_pairs', sig_pairs);

        const verify_result = trace_verify_ring_signature_v1(
            prefix_hash,
            normalized_ring_pubs,
            key_image,
            sig_pairs
        );

        ring_log('verify_result', verify_result);

        if (!verify_result) {
            throw new Error('[ring] FATAL: signature does not verify');
        }

        return sig_pairs;
    } finally {
        cn.free_precomputes(pub_precomputes);
        key_image_precomp.free();
    }
}

function trace_verify_ring_signature_v1(prefix_hash_hex, ring_pubs, key_image_hex, sig_pairs) {
    const prefix_hash = ensure_scalar_hex(prefix_hash_hex, 'prefix_hash_hex');
    const normalized_ring_pubs = normalize_ring_pubs(ring_pubs);
    const key_image = ensure_scalar_hex(key_image_hex, 'key_image_hex');
    const normalized_sig_pairs = normalize_sig_pairs(sig_pairs, normalized_ring_pubs.length);
    const zero_scalar = '0'.repeat(64);

    const pub_precomputes = normalized_ring_pubs.map((pub) => cn.precompute_ring_pub(pub));
    const key_image_precomp = cn.precompute_key_image(key_image);

    try {
        const l_hex_list = new Array(normalized_ring_pubs.length);
        const r_hex_list = new Array(normalized_ring_pubs.length);

        for (let i = 0; i < normalized_ring_pubs.length; i += 1) {
            ring_log(`verify.input[${i}].c`, normalized_sig_pairs[i].c);
            ring_log(`verify.input[${i}].r`, normalized_sig_pairs[i].r);

            const step_out = cn.compute_lsag_step(
                pub_precomputes[i],
                key_image_precomp,
                normalized_sig_pairs[i].c,
                normalized_sig_pairs[i].r
            );

            l_hex_list[i] = step_out.l_hex;
            r_hex_list[i] = step_out.r_hex;

            ring_log(`verify.input[${i}].l_hex`, step_out.l_hex);
            ring_log(`verify.input[${i}].r_hex`, step_out.r_hex);
        }

        const expected_challenge = cn.compute_ring_challenge(prefix_hash, l_hex_list, r_hex_list);

        let actual_challenge = zero_scalar;
        for (let i = 0; i < normalized_sig_pairs.length; i += 1) {
            actual_challenge = cn.sc_add(actual_challenge, normalized_sig_pairs[i].c);
        }

        ring_log('verify.expected_challenge', expected_challenge);
        ring_log('verify.actual_challenge', actual_challenge);

        return actual_challenge === expected_challenge;
    } finally {
        cn.free_precomputes(pub_precomputes);
        key_image_precomp.free();
    }
}

export {
    generate_ring_signature_v1,
    trace_verify_ring_signature_v1,
};