import { get_network } from '../constants/networks.js';

function get_atomic_factor(network = 'mainnet') {
    return 10n ** BigInt(get_network(network).decimals);
}

function sfx_to_atomic(value, network = 'mainnet') {
    const normalized_value = String(value).trim();
    const decimals = get_network(network).decimals;

    if (!/^\d+(\.\d+)?$/.test(normalized_value)) {
        throw new Error('amount must be a non-negative decimal string');
    }

    const [whole_part, fraction_part = ''] = normalized_value.split('.');

    if (fraction_part.length > decimals) {
        throw new Error(`amount supports at most ${decimals} decimal places`);
    }

    const padded_fraction = fraction_part.padEnd(decimals, '0');
    return ((BigInt(whole_part) * get_atomic_factor(network)) + BigInt(padded_fraction || '0')).toString();
}

function atomic_to_sfx(value, network = 'mainnet') {
    const atomic_value = BigInt(value);

    if (atomic_value < 0n) {
        throw new Error('atomic value must be non-negative');
    }

    const decimals = get_network(network).decimals;
    const factor = get_atomic_factor(network);
    const whole_part = atomic_value / factor;
    const fraction_part = atomic_value % factor;

    if (fraction_part === 0n) {
        return whole_part.toString();
    }

    const fraction = fraction_part
        .toString()
        .padStart(decimals, '0')
        .replace(/0+$/, '');

    return `${whole_part.toString()}.${fraction}`;
}

export {
    get_atomic_factor,
    sfx_to_atomic,
    atomic_to_sfx,
};
