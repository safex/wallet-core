import { mn_random } from './mnemonic.js';
import Module from './safex_module.js';

const hash_state_bytes = 200;
const hash_size = 32;
const key_size = 32;

const struct_sizes = {
    ge_p3: 160,
    ge_p2: 120,
    ge_p1p1: 160,
    ge_cached: 160,
    ec_scalar: 32,
    ec_point: 32,
    key_image: 32,
    ge_dsmp: 160 * 8,
};

function valid_hex(hex) {
    return typeof hex === 'string' && /^[0-9a-fA-F]+$/.test(hex);
}

function assert_hex(hex, bytes, name) {
    if (!valid_hex(hex) || hex.length !== bytes * 2) {
        throw new Error(`${name}: expected ${bytes} bytes of hex`);
    }
}

function hextobin(hex) {
    if (hex.length % 2 !== 0) {
        throw new Error('hextobin: invalid hex length');
    }
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i += 1) {
        out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
}

function bintohex(bin) {
    const out = [];
    for (let i = 0; i < bin.length; i += 1) {
        out.push(bin[i].toString(16).padStart(2, '0'));
    }
    return out.join('');
}

function malloc_from_hex(hex) {
    const bin = hextobin(hex);
    const ptr = Module._malloc(bin.length);
    Module.HEAPU8.set(bin, ptr);
    return {
        ptr,
        len: bin.length,
        free: () => Module._free(ptr),
    };
}

function malloc_bytes(len) {
    const ptr = Module._malloc(len);
    return {
        ptr,
        len,
        free: () => Module._free(ptr),
    };
}

function read_hex(ptr, len) {
    return bintohex(Module.HEAPU8.subarray(ptr, ptr + len));
}

function sc_reduce(hex64) {
    assert_hex(hex64, 64, 'sc_reduce');
    const mem = malloc_from_hex(hex64);
    Module.ccall('sc_reduce', 'void', ['number'], [mem.ptr]);
    const out = read_hex(mem.ptr, 64);
    mem.free();
    return out;
}

function sc_reduce32(hex32) {
    assert_hex(hex32, 32, 'sc_reduce32');
    const mem = malloc_from_hex(hex32);
    Module.ccall('sc_reduce32', 'void', ['number'], [mem.ptr]);
    const out = read_hex(mem.ptr, 32);
    mem.free();
    return out;
}

function sc_add(hex_a, hex_b) {
    assert_hex(hex_a, 32, 'sc_add.a');
    assert_hex(hex_b, 32, 'sc_add.b');
    const a = malloc_from_hex(hex_a);
    const b = malloc_from_hex(hex_b);
    const out = malloc_bytes(struct_sizes.ec_scalar);
    Module.ccall('sc_add', 'void', ['number', 'number', 'number'], [out.ptr, a.ptr, b.ptr]);
    const res = read_hex(out.ptr, struct_sizes.ec_scalar);
    a.free();
    b.free();
    out.free();
    return res;
}

function sc_sub(hex_a, hex_b) {
    assert_hex(hex_a, 32, 'sc_sub.a');
    assert_hex(hex_b, 32, 'sc_sub.b');
    const a = malloc_from_hex(hex_a);
    const b = malloc_from_hex(hex_b);
    const out = malloc_bytes(struct_sizes.ec_scalar);
    Module.ccall('sc_sub', 'void', ['number', 'number', 'number'], [out.ptr, a.ptr, b.ptr]);
    const res = read_hex(out.ptr, struct_sizes.ec_scalar);
    a.free();
    b.free();
    out.free();
    return res;
}

function sc_mulsub(c_hex, x_hex, a_hex) {
    assert_hex(c_hex, 32, 'sc_mulsub.c');
    assert_hex(x_hex, 32, 'sc_mulsub.x');
    assert_hex(a_hex, 32, 'sc_mulsub.a');
    const c = malloc_from_hex(c_hex);
    const x = malloc_from_hex(x_hex);
    const a = malloc_from_hex(a_hex);
    const out = malloc_bytes(struct_sizes.ec_scalar);
    Module.ccall('sc_mulsub', 'void', ['number', 'number', 'number', 'number'], [out.ptr, c.ptr, x.ptr, a.ptr]);
    const res = read_hex(out.ptr, struct_sizes.ec_scalar);
    c.free();
    x.free();
    a.free();
    out.free();
    return res;
}

function sc_check(hex32) {
    assert_hex(hex32, 32, 'sc_check');
    const mem = malloc_from_hex(hex32);
    const ok = Module.ccall('sc_check', 'number', ['number'], [mem.ptr]) === 0;
    mem.free();
    return ok;
}

function keccak(hex, inlen, outlen) {
    const input = hextobin(hex);
    if (input.length !== inlen) {
        throw new Error(`keccak: expected ${inlen} input bytes`);
    }
    if (outlen <= 0) {
        throw new Error('keccak: invalid output length');
    }
    const input_mem = malloc_bytes(inlen);
    const out_mem = malloc_bytes(outlen);
    Module.HEAPU8.set(input, input_mem.ptr);
    Module._keccak(input_mem.ptr, inlen | 0, out_mem.ptr, outlen | 0);
    const out = read_hex(out_mem.ptr, outlen);
    input_mem.free();
    out_mem.free();
    return out;
}

function cn_fast_hash(hex, inlen = Math.floor(hex.length / 2)) {
    return keccak(hex, inlen, hash_state_bytes).slice(0, hash_size * 2);
}

function sc_reduce32_pure(hex32) {
    assert_hex(hex32, 32, 'sc_reduce32_pure');
    const n = BigInt(`0x${hex32}`);
    const l = BigInt('0x1000000000000000000000000000000014def9dea2f79cd65812631a5cf5d3ed');
    return (n % l).toString(16).padStart(64, '0');
}

function hash_to_scalar(hex) {
    const raw_hash = cn_fast_hash(hex);
    return sc_reduce32(raw_hash);
}

function random_scalar() {
    return sc_reduce(mn_random(64 * 8)).slice(0, struct_sizes.ec_scalar * 2);
}

function ge_frombytes_to_p3_ptr(point_hex) {
    assert_hex(point_hex, 32, 'ge_frombytes_to_p3_ptr');
    const point_mem = malloc_from_hex(point_hex);
    const p3 = malloc_bytes(struct_sizes.ge_p3);
    const rc = Module.ccall('ge_frombytes_vartime', 'number', ['number', 'number'], [p3.ptr, point_mem.ptr]);
    point_mem.free();
    if (rc !== 0) {
        p3.free();
        throw new Error('ge_frombytes_vartime failed');
    }
    return p3;
}

function ge_p3_tobytes_from_ptr(p3_ptr) {
    const out = malloc_bytes(struct_sizes.ec_point);
    Module.ccall('ge_p3_tobytes', 'void', ['number', 'number'], [out.ptr, p3_ptr]);
    const res = read_hex(out.ptr, struct_sizes.ec_point);
    out.free();
    return res;
}

function ge_tobytes_from_p2_ptr(p2_ptr) {
    const out = malloc_bytes(struct_sizes.ec_point);
    Module.ccall('ge_tobytes', 'void', ['number', 'number'], [out.ptr, p2_ptr]);
    const res = read_hex(out.ptr, struct_sizes.ec_point);
    out.free();
    return res;
}

function ge_scalarmult_base_to_bytes(sec_hex) {
    assert_hex(sec_hex, 32, 'ge_scalarmult_base_to_bytes');
    const sec = malloc_from_hex(sec_hex);
    const p3 = malloc_bytes(struct_sizes.ge_p3);
    Module.ccall('ge_scalarmult_base', 'void', ['number', 'number'], [p3.ptr, sec.ptr]);
    const res = ge_p3_tobytes_from_ptr(p3.ptr);
    sec.free();
    p3.free();
    return res;
}

function ge_scalarmult_p3_to_p2_ptr(p3_ptr, sec_hex) {
    assert_hex(sec_hex, 32, 'ge_scalarmult_p3_to_p2_ptr');
    const sec = malloc_from_hex(sec_hex);
    const p2 = malloc_bytes(struct_sizes.ge_p2);
    Module.ccall('ge_scalarmult', 'void', ['number', 'number', 'number'], [p2.ptr, sec.ptr, p3_ptr]);
    sec.free();
    return p2;
}

function hash_to_ec_p3_ptr(pub_hex) {
    assert_hex(pub_hex, 32, 'hash_to_ec_p3_ptr');
    const h_mem = malloc_bytes(hash_size);
    const point_m = malloc_bytes(struct_sizes.ge_p2);
    const point2_m = malloc_bytes(struct_sizes.ge_p1p1);
    const res_m = malloc_bytes(struct_sizes.ge_p3);
    const hash = hextobin(cn_fast_hash(pub_hex, key_size));
    Module.HEAPU8.set(hash, h_mem.ptr);
    Module.ccall('ge_fromfe_frombytes_vartime', 'void', ['number', 'number'], [point_m.ptr, h_mem.ptr]);
    Module.ccall('ge_mul8', 'void', ['number', 'number'], [point2_m.ptr, point_m.ptr]);
    Module.ccall('ge_p1p1_to_p3', 'void', ['number', 'number'], [res_m.ptr, point2_m.ptr]);
    h_mem.free();
    point_m.free();
    point2_m.free();
    return res_m;
}

function hash_to_ec_bytes(pub_hex) {
    const p3 = hash_to_ec_p3_ptr(pub_hex);
    const out = ge_p3_tobytes_from_ptr(p3.ptr);
    p3.free();
    return out;
}

function sec_key_to_pub(sec_hex) {
    return ge_scalarmult_base_to_bytes(sec_hex);
}

function generate_key_derivation(pub_hex, sec_hex) {
    assert_hex(pub_hex, 32, 'generate_key_derivation.pub');
    assert_hex(sec_hex, 32, 'generate_key_derivation.sec');
    const pub_p3 = ge_frombytes_to_p3_ptr(pub_hex);
    const sec = malloc_from_hex(sec_hex);
    const ge_p2 = malloc_bytes(struct_sizes.ge_p2);
    const ge_p1p1 = malloc_bytes(struct_sizes.ge_p1p1);
    Module.ccall('ge_scalarmult', 'void', ['number', 'number', 'number'], [ge_p2.ptr, sec.ptr, pub_p3.ptr]);
    Module.ccall('ge_mul8', 'void', ['number', 'number'], [ge_p1p1.ptr, ge_p2.ptr]);
    Module.ccall('ge_p1p1_to_p2', 'void', ['number', 'number'], [ge_p2.ptr, ge_p1p1.ptr]);
    const out = ge_tobytes_from_p2_ptr(ge_p2.ptr);
    pub_p3.free();
    sec.free();
    ge_p2.free();
    ge_p1p1.free();
    return out;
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

function derivation_to_scalar(derivation_hex, output_index) {
    assert_hex(derivation_hex, 32, 'derivation_to_scalar.derivation');
    const encoded_index = encode_varint(output_index);
    return hash_to_scalar(derivation_hex + encoded_index);
}

function derive_secret_key(derivation_hex, output_index, spend_sec_hex) {
    assert_hex(spend_sec_hex, 32, 'derive_secret_key.spend_sec');
    const scalar_hex = derivation_to_scalar(derivation_hex, output_index);
    return sc_add(spend_sec_hex, scalar_hex);
}

function derive_public_key(derivation_hex, output_index, spend_pub_hex) {
    assert_hex(derivation_hex, 32, 'derive_public_key.derivation');
    assert_hex(spend_pub_hex, 32, 'derive_public_key.spend_pub');
    const base_mem = malloc_from_hex(spend_pub_hex);
    const point1 = malloc_bytes(struct_sizes.ge_p3);
    const point2 = malloc_bytes(struct_sizes.ge_p3);
    const point3 = malloc_bytes(struct_sizes.ge_cached);
    const point4 = malloc_bytes(struct_sizes.ge_p1p1);
    const point5 = malloc_bytes(struct_sizes.ge_p2);
    const derived = malloc_bytes(struct_sizes.ec_point);

    const rc = Module.ccall('ge_frombytes_vartime', 'number', ['number', 'number'], [point1.ptr, base_mem.ptr]);
    if (rc !== 0) {
        base_mem.free();
        point1.free();
        point2.free();
        point3.free();
        point4.free();
        point5.free();
        derived.free();
        throw new Error('derive_public_key: ge_frombytes_vartime failed');
    }

    const scalar_hex = derivation_to_scalar(derivation_hex, output_index);
    const scalar_mem = malloc_from_hex(scalar_hex);

    Module.ccall('ge_scalarmult_base', 'void', ['number', 'number'], [point2.ptr, scalar_mem.ptr]);
    Module.ccall('ge_p3_to_cached', 'void', ['number', 'number'], [point3.ptr, point2.ptr]);
    Module.ccall('ge_add', 'void', ['number', 'number', 'number'], [point4.ptr, point1.ptr, point3.ptr]);
    Module.ccall('ge_p1p1_to_p2', 'void', ['number', 'number'], [point5.ptr, point4.ptr]);
    Module.ccall('ge_tobytes', 'void', ['number', 'number'], [derived.ptr, point5.ptr]);

    const out = read_hex(derived.ptr, struct_sizes.ec_point);

    base_mem.free();
    point1.free();
    point2.free();
    point3.free();
    point4.free();
    point5.free();
    derived.free();
    scalar_mem.free();

    return out;
}

function generate_key_image(pub_hex, sec_hex) {
    assert_hex(pub_hex, 32, 'generate_key_image.pub');
    assert_hex(sec_hex, 32, 'generate_key_image.sec');
    if (!sc_check(sec_hex)) {
        throw new Error('generate_key_image: invalid secret scalar');
    }
    const hp_p3 = hash_to_ec_p3_ptr(pub_hex);
    const img_p2 = ge_scalarmult_p3_to_p2_ptr(hp_p3.ptr, sec_hex);
    const out = ge_tobytes_from_p2_ptr(img_p2.ptr);
    hp_p3.free();
    img_p2.free();
    return out;
}

function precompute_ring_pub(pub_hex) {
    assert_hex(pub_hex, 32, 'precompute_ring_pub.pub');
    const pub_p3 = ge_frombytes_to_p3_ptr(pub_hex);
    const hp_p3 = hash_to_ec_p3_ptr(pub_hex);
    return {
        pub_hex: pub_hex.toLowerCase(),
        pub_p3,
        hp_p3,
        free() {
            this.pub_p3.free();
            this.hp_p3.free();
        },
    };
}

function precompute_key_image(key_image_hex) {
    assert_hex(key_image_hex, 32, 'precompute_key_image.key_image');
    const key_image_p3 = ge_frombytes_to_p3_ptr(key_image_hex);
    const dsmp = malloc_bytes(struct_sizes.ge_dsmp);
    Module.ccall('ge_dsm_precomp', 'void', ['number', 'number'], [dsmp.ptr, key_image_p3.ptr]);
    return {
        key_image_hex: key_image_hex.toLowerCase(),
        key_image_p3,
        dsmp,
        free() {
            this.key_image_p3.free();
            this.dsmp.free();
        },
    };
}

function compute_lsag_step(pub_precomp, key_image_precomp, c_hex, r_hex) {
    assert_hex(c_hex, 32, 'compute_lsag_step.c');
    assert_hex(r_hex, 32, 'compute_lsag_step.r');

    const c = malloc_from_hex(c_hex);
    const r = malloc_from_hex(r_hex);

    const l_p2 = malloc_bytes(struct_sizes.ge_p2);
    const r_p2 = malloc_bytes(struct_sizes.ge_p2);

    Module.ccall(
        'ge_double_scalarmult_base_vartime',
        'void',
        ['number', 'number', 'number', 'number'],
        [l_p2.ptr, c.ptr, pub_precomp.pub_p3.ptr, r.ptr]
    );

    Module.ccall(
        'ge_double_scalarmult_precomp_vartime',
        'void',
        ['number', 'number', 'number', 'number', 'number'],
        [r_p2.ptr, r.ptr, pub_precomp.hp_p3.ptr, c.ptr, key_image_precomp.dsmp.ptr]
    );

    const l_hex = ge_tobytes_from_p2_ptr(l_p2.ptr);
    const r_hex_out = ge_tobytes_from_p2_ptr(r_p2.ptr);

    c.free();
    r.free();
    l_p2.free();
    r_p2.free();

    return { l_hex, r_hex: r_hex_out };
}

function compute_real_lsag_step(pub_precomp, alpha_hex) {
    assert_hex(alpha_hex, 32, 'compute_real_lsag_step.alpha');

    const alpha = malloc_from_hex(alpha_hex);
    const l_p3 = malloc_bytes(struct_sizes.ge_p3);
    const r_p2 = malloc_bytes(struct_sizes.ge_p2);

    Module.ccall('ge_scalarmult_base', 'void', ['number', 'number'], [l_p3.ptr, alpha.ptr]);
    Module.ccall('ge_scalarmult', 'void', ['number', 'number', 'number'], [r_p2.ptr, alpha.ptr, pub_precomp.hp_p3.ptr]);

    const l_hex = ge_p3_tobytes_from_ptr(l_p3.ptr);
    const r_hex = ge_tobytes_from_p2_ptr(r_p2.ptr);

    alpha.free();
    l_p3.free();
    r_p2.free();

    return { l_hex, r_hex };
}

function hash_ring_step(prefix_hash_hex, l_hex, r_hex) {
    assert_hex(prefix_hash_hex, 32, 'hash_ring_step.prefix_hash');
    assert_hex(l_hex, 32, 'hash_ring_step.l');
    assert_hex(r_hex, 32, 'hash_ring_step.r');
    return hash_to_scalar(prefix_hash_hex + l_hex + r_hex);
}

function compute_ring_challenge(prefix_hash_hex, l_hex_list, r_hex_list) {
    assert_hex(prefix_hash_hex, 32, 'compute_ring_challenge.prefix_hash');

    if (!Array.isArray(l_hex_list) || !Array.isArray(r_hex_list) || l_hex_list.length !== r_hex_list.length || l_hex_list.length < 1) {
        throw new Error('compute_ring_challenge: expected non-empty equal-length L/R arrays');
    }

    let transcript_hex = prefix_hash_hex;

    for (let i = 0; i < l_hex_list.length; i += 1) {
        assert_hex(l_hex_list[i], 32, `compute_ring_challenge.l_hex_list[${i}]`);
        assert_hex(r_hex_list[i], 32, `compute_ring_challenge.r_hex_list[${i}]`);
        transcript_hex += l_hex_list[i];
        transcript_hex += r_hex_list[i];
    }

    return hash_to_scalar(transcript_hex);
}

function free_precomputes(precomputes) {
    for (const item of precomputes) {
        if (item && typeof item.free === 'function') {
            item.free();
        }
    }
}

const cnutil_signing = {
    struct_sizes,
    valid_hex,
    hextobin,
    bintohex,
    cn_fast_hash,
    hash_to_scalar,
    random_scalar,
    sc_reduce,
    sc_reduce32,
    sc_reduce32_pure,
    sc_add,
    sc_sub,
    sc_mulsub,
    sc_check,
    sec_key_to_pub,
    generate_key_derivation,
    derivation_to_scalar,
    derive_secret_key,
    derive_public_key,
    generate_key_image,
    hash_to_ec_bytes,
    ge_scalarmult_base_to_bytes,
    precompute_ring_pub,
    precompute_key_image,
    compute_lsag_step,
    compute_real_lsag_step,
    hash_ring_step,
    compute_ring_challenge,
    free_precomputes,
};

export default cnutil_signing;