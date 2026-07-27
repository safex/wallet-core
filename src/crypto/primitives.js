import cn from './cnutil_signing.js';

function random_private_key() {
    return cn.random_scalar().toLowerCase();
}

function secret_key_to_public_key(private_key) {
    return cn.sec_key_to_pub(private_key).toLowerCase();
}

function fast_hash(hex) {
    return cn.cn_fast_hash(hex).toLowerCase();
}

function generate_key_derivation(public_key, private_key) {
    return cn.generate_key_derivation(public_key, private_key).toLowerCase();
}

function derive_output_public_key(derivation, output_index, public_spend_key) {
    return cn.derive_public_key(derivation, output_index, public_spend_key).toLowerCase();
}

function derive_output_private_key(derivation, output_index, private_spend_key) {
    return cn.derive_secret_key(derivation, output_index, private_spend_key).toLowerCase();
}

function generate_key_image(public_output_key, private_output_key) {
    return cn.generate_key_image(public_output_key, private_output_key).toLowerCase();
}

function is_valid_private_scalar(private_key) {
    try {
        return cn.sc_check(private_key) === true;
    } catch {
        return false;
    }
}

export {
    random_private_key,
    secret_key_to_public_key,
    fast_hash,
    generate_key_derivation,
    derive_output_public_key,
    derive_output_private_key,
    generate_key_image,
    is_valid_private_scalar,
};
