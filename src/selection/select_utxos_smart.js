function normalize_bigint_string(value, name) {
    try {
        return BigInt(value).toString();
    } catch {
        throw new Error(`${name}: expected bigint-like value`);
    }
}

function normalize_utxo_for_selection(utxo, index) {
    if (!utxo || typeof utxo !== 'object') {
        throw new Error(`utxos[${index}]: expected object`);
    }

    const amount_atomic = normalize_bigint_string(utxo.amount_atomic, `utxos[${index}].amount_atomic`);
    const mined_height = Number(utxo.mined_height ?? 0);
    const vout_index = Number(utxo.vout_index ?? 0);
    const txid = String(utxo.txid ?? '');
    const id = String(utxo.id ?? '');
    const spent = utxo.spent === true;
    const locked = utxo.locked === true;
    const unlocked = utxo.unlocked !== false;

    if (!Number.isInteger(mined_height) || mined_height < 0) {
        throw new Error(`utxos[${index}].mined_height: expected non-negative integer`);
    }

    if (!Number.isInteger(vout_index) || vout_index < 0) {
        throw new Error(`utxos[${index}].vout_index: expected non-negative integer`);
    }

    if (!/^[0-9a-f]{64}$/i.test(txid)) {
        throw new Error(`utxos[${index}].txid: expected 64 hex chars`);
    }

    if (id.length === 0) {
        throw new Error(`utxos[${index}].id: expected non-empty string`);
    }

    if (spent) {
        throw new Error(`utxos[${index}]: already spent`);
    }

    if (locked) {
        throw new Error(`utxos[${index}]: currently locked`);
    }

    if (!unlocked) {
        throw new Error(`utxos[${index}]: currently not unlocked`);
    }

    return {
        ...utxo,
        id,
        txid: txid.toLowerCase(),
        vout_index,
        mined_height,
        amount_atomic,
        spent,
        locked,
        unlocked,
    };
}

function sort_utxos_deterministic(utxos, direction = 'asc') {
    const multiplier = direction === 'desc' ? -1 : 1;

    return [...utxos].sort((left, right) => {
        const left_amount = BigInt(left.amount_atomic);
        const right_amount = BigInt(right.amount_atomic);

        if (left_amount !== right_amount) {
            return (left_amount < right_amount ? -1 : 1) * multiplier;
        }

        if (left.mined_height !== right.mined_height) {
            return (left.mined_height - right.mined_height) * multiplier;
        }

        if (left.txid !== right.txid) {
            return left.txid.localeCompare(right.txid) * multiplier;
        }

        if (left.vout_index !== right.vout_index) {
            return (left.vout_index - right.vout_index) * multiplier;
        }

        return left.id.localeCompare(right.id) * multiplier;
    });
}

function compare_candidate_priority(left, right) {
    if (left.exact_required_total_match !== right.exact_required_total_match) {
        return left.exact_required_total_match ? -1 : 1;
    }

    if (left.input_count !== right.input_count) {
        return left.input_count - right.input_count;
    }

    if (left.total_overshoot_atomic !== right.total_overshoot_atomic) {
        return left.total_overshoot_atomic < right.total_overshoot_atomic ? -1 : 1;
    }

    if (left.change_before_fee_atomic !== right.change_before_fee_atomic) {
        return left.change_before_fee_atomic < right.change_before_fee_atomic ? -1 : 1;
    }

    const left_signature = left.selected_utxos
        .map((entry) => `${entry.mined_height}:${entry.txid}:${entry.vout_index}:${entry.id}`)
        .join('|');

    const right_signature = right.selected_utxos
        .map((entry) => `${entry.mined_height}:${entry.txid}:${entry.vout_index}:${entry.id}`)
        .join('|');

    return left_signature.localeCompare(right_signature);
}

function make_candidate({
                            selected_utxos,
                            running_total,
                            send_amount_atomic,
                            fee_atomic,
                            required_total_atomic,
                        }) {
    const total = BigInt(running_total);
    const send_amount = BigInt(send_amount_atomic);
    const fee = BigInt(fee_atomic);
    const required_total = BigInt(required_total_atomic);

    return {
        selected_utxos: [...selected_utxos],
        selected_total_atomic: total.toString(),
        change_before_fee_atomic: (total - send_amount).toString(),
        spend_covering_change_atomic: (total - required_total).toString(),
        total_overshoot_atomic: total - required_total,
        target_amount_atomic: send_amount.toString(),
        fee_atomic: fee.toString(),
        required_total_atomic: required_total.toString(),
        input_count: selected_utxos.length,
        exact_required_total_match: total === required_total,
    };
}

function enumerate_best_candidate({
                                      sorted_utxos,
                                      send_amount_atomic,
                                      fee_atomic,
                                      required_total_atomic,
                                      max_input_count = null,
                                  }) {
    const required_total = BigInt(required_total_atomic);
    let best_candidate = null;

    function visit(start_index, running_selection, running_total) {
        if (running_total >= required_total) {
            const candidate = make_candidate({
                selected_utxos: running_selection,
                running_total,
                send_amount_atomic,
                fee_atomic,
                required_total_atomic,
            });

            if (!best_candidate || compare_candidate_priority(candidate, best_candidate) < 0) {
                best_candidate = candidate;
            }

            return;
        }

        if (start_index >= sorted_utxos.length) {
            return;
        }

        if (max_input_count !== null && running_selection.length >= max_input_count) {
            return;
        }

        if (best_candidate && running_selection.length >= best_candidate.input_count) {
            return;
        }

        let remaining_possible = 0n;
        for (let index = start_index; index < sorted_utxos.length; index += 1) {
            remaining_possible += BigInt(sorted_utxos[index].amount_atomic);
        }

        if (running_total + remaining_possible < required_total) {
            return;
        }

        for (let index = start_index; index < sorted_utxos.length; index += 1) {
            const utxo = sorted_utxos[index];
            running_selection.push(utxo);
            visit(index + 1, running_selection, running_total + BigInt(utxo.amount_atomic));
            running_selection.pop();
        }
    }

    visit(0, [], 0n);
    return best_candidate;
}

function select_utxos_smart({
                                utxos,
                                target_amount_atomic,
                                fee_atomic = '0',
                                max_input_count = null,
                            }) {
    if (!Array.isArray(utxos)) {
        throw new Error('utxos: expected array');
    }

    const normalized_target = normalize_bigint_string(target_amount_atomic, 'target_amount_atomic');
    const normalized_fee = normalize_bigint_string(fee_atomic, 'fee_atomic');
    const target = BigInt(normalized_target);
    const fee = BigInt(normalized_fee);
    const required_total = target + fee;

    if (target <= 0n) {
        throw new Error('target_amount_atomic: expected positive amount');
    }

    if (fee < 0n) {
        throw new Error('fee_atomic: expected non-negative amount');
    }

    const normalized_utxos = utxos.map(normalize_utxo_for_selection);
    const sorted_utxos = sort_utxos_deterministic(normalized_utxos, 'asc');

    const total_available = sorted_utxos.reduce(
        (sum, utxo) => sum + BigInt(utxo.amount_atomic),
        0n
    );

    if (total_available < required_total) {
        throw new Error(`insufficient funds: shortage ${(required_total - total_available).toString()}`);
    }

    const best_candidate = enumerate_best_candidate({
        sorted_utxos,
        send_amount_atomic: normalized_target,
        fee_atomic: normalized_fee,
        required_total_atomic: required_total.toString(),
        max_input_count,
    });

    if (!best_candidate) {
        const reason = max_input_count === null
            ? 'select_utxos_smart: failed to find candidate'
            : `select_utxos_smart: no candidate within max_input_count=${max_input_count}`;
        throw new Error(reason);
    }

    return {
        target_amount_atomic: normalized_target,
        fee_atomic: normalized_fee,
        required_total_atomic: required_total.toString(),
        selected_total_atomic: best_candidate.selected_total_atomic,
        change_before_fee_atomic: best_candidate.change_before_fee_atomic,
        spend_covering_change_atomic: best_candidate.spend_covering_change_atomic,
        selected_utxos: best_candidate.selected_utxos,
        selection_policy: 'required_total_then_min_inputs_then_lowest_overshoot_then_deterministic',
        exact_match: best_candidate.exact_required_total_match,
        selected_input_count: best_candidate.input_count,
    };
}

export {
    normalize_utxo_for_selection,
    sort_utxos_deterministic,
    select_utxos_smart,
};