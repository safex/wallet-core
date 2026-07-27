export const DEFAULT_MIXIN = 6;
export const MIN_MIXIN = 1;

export function normalize_mixin(value = DEFAULT_MIXIN, name = 'mixin') {
    const normalized = Number(value);

    if (!Number.isInteger(normalized) || normalized < MIN_MIXIN) {
        throw new Error(`${name}: expected an integer greater than or equal to ${MIN_MIXIN}`);
    }

    return normalized;
}

export function mixin_to_ring_size(mixin = DEFAULT_MIXIN) {
    return normalize_mixin(mixin) + 1;
}

export function ring_size_to_mixin(ring_size) {
    const normalized = Number(ring_size);

    if (!Number.isInteger(normalized) || normalized < MIN_MIXIN + 1) {
        throw new Error(`ring_size: expected an integer greater than or equal to ${MIN_MIXIN + 1}`);
    }

    return normalized - 1;
}

export function assert_ring_size_matches_mixin(ring_size, mixin, name = 'ring_size') {
    const normalized_mixin = normalize_mixin(mixin);
    const expected_ring_size = normalized_mixin + 1;
    const normalized_ring_size = Number(ring_size);

    if (!Number.isInteger(normalized_ring_size) || normalized_ring_size !== expected_ring_size) {
        throw new Error(
            `${name}: expected ${expected_ring_size} members for mixin ${normalized_mixin}, received ${ring_size}`
        );
    }

    return normalized_ring_size;
}
