import {
    decode_swif,
    derive_private_view_key,
    encode_swif,
    is_valid_private_spend_key,
} from '@safex/swif';
import cn from '../crypto/cnutil_signing.js';
import mnemonic from '../crypto/mnemonic.js';
import { get_network } from '../constants/networks.js';
import { encode_wallet_address } from './wallet_address.js';

function assert_private_key(value, name) {
    if (typeof value !== 'string' || !/^[0-9a-fA-F]{64}$/.test(value)) {
        throw new Error(`${name}: expected 32-byte hexadecimal private key`);
    }

    const normalized = value.toLowerCase();

    if (!cn.sc_check(normalized)) {
        throw new Error(`${name}: invalid scalar`);
    }

    return normalized;
}

function build_wallet_identity({
    private_spend_key,
    private_view_key,
    network = 'mainnet',
    source = 'keys',
    seed_phrase = null,
}) {
    const normalized_network = get_network(network).name;
    const normalized_private_spend_key = assert_private_key(private_spend_key, 'private_spend_key');
    const normalized_private_view_key = assert_private_key(private_view_key, 'private_view_key');
    const public_spend_key = cn.sec_key_to_pub(normalized_private_spend_key).toLowerCase();
    const public_view_key = cn.sec_key_to_pub(normalized_private_view_key).toLowerCase();
    const address = encode_wallet_address({
        public_spend_key,
        public_view_key,
        network: normalized_network,
    });
    const deterministic_view_key =
        normalized_private_view_key === derive_private_view_key(normalized_private_spend_key);
    const swif = deterministic_view_key
        ? encode_swif({
            private_spend_key: normalized_private_spend_key,
            network: normalized_network,
        })
        : null;

    return Object.freeze({
        network: normalized_network,
        source,
        deterministic_view_key,
        private_spend_key: normalized_private_spend_key,
        private_view_key: normalized_private_view_key,
        public_spend_key,
        public_view_key,
        address,
        swif,
        seed_phrase,
        // Compatibility aliases for existing Safex code.
        spend_sec: normalized_private_spend_key,
        view_sec: normalized_private_view_key,
        spend_pub: public_spend_key,
        view_pub: public_view_key,
    });
}

function create_wallet_identity({ network = 'mainnet', include_seed_phrase = true } = {}) {
    const private_spend_key = cn.random_scalar().toLowerCase();
    const private_view_key = derive_private_view_key(private_spend_key);
    const seed_phrase = include_seed_phrase
        ? mnemonic.mn_encode(private_spend_key, 'english')
        : null;

    return build_wallet_identity({
        private_spend_key,
        private_view_key,
        network,
        source: 'generated',
        seed_phrase,
    });
}

function restore_wallet_identity_from_spend_key({
    private_spend_key,
    spend_sec = private_spend_key,
    network = 'mainnet',
    include_seed_phrase = true,
}) {
    if (!is_valid_private_spend_key(spend_sec)) {
        throw new Error('private_spend_key: invalid canonical private spend key');
    }

    const normalized_private_spend_key = String(spend_sec).toLowerCase();
    const private_view_key = derive_private_view_key(normalized_private_spend_key);
    const seed_phrase = include_seed_phrase
        ? mnemonic.mn_encode(normalized_private_spend_key, 'english')
        : null;

    return build_wallet_identity({
        private_spend_key: normalized_private_spend_key,
        private_view_key,
        network,
        source: 'private_spend_key',
        seed_phrase,
    });
}

function restore_wallet_identity_from_swif({ swif, expected_network } = {}) {
    const decoded = decode_swif(swif, { expected_network });

    return build_wallet_identity({
        private_spend_key: decoded.private_spend_key,
        private_view_key: decoded.private_view_key,
        network: decoded.network,
        source: 'swif',
        seed_phrase: mnemonic.mn_encode(decoded.private_spend_key, 'english'),
    });
}

function restore_wallet_identity_from_keys({
    private_spend_key,
    private_view_key,
    spend_sec = private_spend_key,
    view_sec = private_view_key,
    network = 'mainnet',
}) {
    return build_wallet_identity({
        private_spend_key: spend_sec,
        private_view_key: view_sec,
        network,
        source: 'full_keys',
    });
}

function restore_wallet_identity_from_seed({ seed_phrase, network = 'mainnet' }) {
    if (typeof seed_phrase !== 'string' || seed_phrase.trim() === '') {
        throw new Error('seed_phrase is required');
    }

    const private_spend_key = mnemonic.mn_decode(seed_phrase.trim(), 'english');

    return restore_wallet_identity_from_spend_key({
        private_spend_key,
        network,
        include_seed_phrase: true,
    });
}

function to_public_wallet_identity(identity) {
    if (!identity || typeof identity !== 'object') {
        throw new Error('identity: expected object');
    }

    return Object.freeze({
        network: identity.network,
        public_spend_key: identity.public_spend_key ?? identity.spend_pub,
        public_view_key: identity.public_view_key ?? identity.view_pub,
        address: identity.address,
    });
}

export {
    build_wallet_identity,
    create_wallet_identity,
    restore_wallet_identity_from_spend_key,
    restore_wallet_identity_from_swif,
    restore_wallet_identity_from_keys,
    restore_wallet_identity_from_seed,
    to_public_wallet_identity,
};
