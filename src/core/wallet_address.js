import { decode as base58_decode, encode as base58_encode } from '@safex/base58';
import cn from '../crypto/cnutil_signing.js';
import { get_network } from '../constants/networks.js';

function assert_public_key(value, name) {
    if (typeof value !== 'string' || !/^[0-9a-fA-F]{64}$/.test(value)) {
        throw new Error(`${name}: expected 32-byte hexadecimal public key`);
    }

    return value.toLowerCase();
}

function encode_varint(value) {
    let remaining = BigInt(value);

    if (remaining < 0n) {
        throw new Error('varint value must be non-negative');
    }

    let output = '';

    while (remaining >= 0x80n) {
        output += Number((remaining & 0x7fn) | 0x80n).toString(16).padStart(2, '0');
        remaining >>= 7n;
    }

    output += Number(remaining).toString(16).padStart(2, '0');
    return output;
}

function decode_varint(hex) {
    if (typeof hex !== 'string' || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
        throw new Error('decode_varint: expected hexadecimal bytes');
    }

    let value = 0n;
    let shift = 0n;

    for (let offset = 0; offset < hex.length; offset += 2) {
        const byte = BigInt(Number.parseInt(hex.slice(offset, offset + 2), 16));
        value |= (byte & 0x7fn) << shift;

        if ((byte & 0x80n) === 0n) {
            return {
                value,
                bytes_read: (offset / 2) + 1,
            };
        }

        shift += 7n;

        if (shift > 63n) {
            throw new Error('decode_varint: value is too large');
        }
    }

    throw new Error('decode_varint: truncated value');
}

function get_network_address_prefix_decimal(network = 'mainnet') {
    return get_network(network).address_prefix_decimal;
}

function encode_wallet_address({
    public_spend_key,
    public_view_key,
    spend_pub = public_spend_key,
    view_pub = public_view_key,
    network = 'mainnet',
}) {
    const normalized_spend_pub = assert_public_key(spend_pub, 'public_spend_key');
    const normalized_view_pub = assert_public_key(view_pub, 'public_view_key');
    const prefix_decimal = get_network_address_prefix_decimal(network);
    const payload = `${encode_varint(prefix_decimal)}${normalized_spend_pub}${normalized_view_pub}`;
    const checksum = cn.cn_fast_hash(payload).slice(0, 8);

    return base58_encode(`${payload}${checksum}`);
}

function decode_wallet_address({ address, network = 'mainnet' }) {
    if (typeof address !== 'string' || address.trim() === '') {
        throw new Error('address: expected non-empty string');
    }

    let decoded_hex;

    try {
        decoded_hex = base58_decode(address.trim());
    } catch (error) {
        throw new Error(`invalid Safex address encoding: ${error instanceof Error ? error.message : String(error)}`);
    }

    const decoded_prefix = decode_varint(decoded_hex);
    const prefix_hex_length = decoded_prefix.bytes_read * 2;
    const expected_payload_length = prefix_hex_length + 64 + 64;
    const expected_total_length = expected_payload_length + 8;

    if (decoded_hex.length !== expected_total_length) {
        throw new Error('invalid Safex address length');
    }

    const expected_prefix = BigInt(get_network_address_prefix_decimal(network));

    if (decoded_prefix.value !== expected_prefix) {
        throw new Error(`Safex address belongs to a different network prefix: ${decoded_prefix.value.toString()}`);
    }

    const payload = decoded_hex.slice(0, expected_payload_length);
    const supplied_checksum = decoded_hex.slice(expected_payload_length);
    const expected_checksum = cn.cn_fast_hash(payload).slice(0, 8);

    if (supplied_checksum !== expected_checksum) {
        throw new Error('invalid Safex address checksum');
    }

    const public_spend_key = payload.slice(prefix_hex_length, prefix_hex_length + 64);
    const public_view_key = payload.slice(prefix_hex_length + 64, prefix_hex_length + 128);

    assert_public_key(public_spend_key, 'address.public_spend_key');
    assert_public_key(public_view_key, 'address.public_view_key');

    return Object.freeze({
        address: address.trim(),
        network: get_network(network).name,
        prefix_decimal: Number(decoded_prefix.value),
        public_spend_key,
        public_view_key,
        spend_pub: public_spend_key,
        view_pub: public_view_key,
    });
}

function is_valid_wallet_address(address, { network = 'mainnet' } = {}) {
    try {
        decode_wallet_address({ address, network });
        return true;
    } catch {
        return false;
    }
}

export {
    encode_varint,
    decode_varint,
    get_network_address_prefix_decimal,
    encode_wallet_address,
    decode_wallet_address,
    is_valid_wallet_address,
};
