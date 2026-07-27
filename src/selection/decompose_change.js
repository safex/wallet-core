function to_bigint(value, name) {
    try {
        return typeof value === 'bigint' ? value : BigInt(value);
    } catch {
        throw new Error(`${name}: invalid bigint-like value`);
    }
}

function decompose_amount_into_digits(amount, dust_threshold = 0n) {
    const normalized_amount = to_bigint(amount, 'amount');
    const normalized_dust_threshold = to_bigint(dust_threshold, 'dust_threshold');

    if (normalized_amount < 0n) {
        throw new Error('amount: must be >= 0');
    }

    if (normalized_dust_threshold < 0n) {
        throw new Error('dust_threshold: must be >= 0');
    }

    if (normalized_amount === 0n) {
        return [];
    }

    const outputs = [];
    let remaining = normalized_amount;
    let order = 1n;
    let dust = 0n;

    while (remaining > 0n) {
        const digit = remaining % 10n;
        remaining /= 10n;

        if (digit !== 0n) {
            const chunk = digit * order;

            if (chunk <= normalized_dust_threshold) {
                dust += chunk;
            } else {
                outputs.push(chunk);
            }
        }

        order *= 10n;
    }

    if (dust > 0n) {
        outputs.push(dust);
    }

    outputs.sort((left, right) => {
        if (left === right) {
            return 0;
        }

        return left < right ? -1 : 1;
    });

    return outputs;
}

function decompose_change({
                              total_in,
                              send_amount,
                              fee,
                              dust_threshold = 0n,
                          }) {
    const normalized_total_in = to_bigint(total_in, 'total_in');
    const normalized_send_amount = to_bigint(send_amount, 'send_amount');
    const normalized_fee = to_bigint(fee, 'fee');
    const normalized_dust_threshold = to_bigint(dust_threshold, 'dust_threshold');

    if (normalized_total_in < 0n) {
        throw new Error('total_in: must be >= 0');
    }

    if (normalized_send_amount < 0n) {
        throw new Error('send_amount: must be >= 0');
    }

    if (normalized_fee < 0n) {
        throw new Error('fee: must be >= 0');
    }

    if (normalized_dust_threshold < 0n) {
        throw new Error('dust_threshold: must be >= 0');
    }

    const spent = normalized_send_amount + normalized_fee;

    if (spent > normalized_total_in) {
        throw new Error(
            `insufficient funds: total_in=${normalized_total_in} send_amount=${normalized_send_amount} fee=${normalized_fee}`
        );
    }

    const change = normalized_total_in - spent;
    const outputs = decompose_amount_into_digits(change, normalized_dust_threshold);

    return {
        change,
        outputs,
    };
}

export {
    decompose_amount_into_digits,
    decompose_change,
};