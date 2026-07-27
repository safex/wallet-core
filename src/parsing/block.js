import { parse_transaction } from './transaction.js';

function parse_json_input(value, name) {
    if (typeof value === 'string') {
        try {
            return JSON.parse(value);
        } catch (error) {
            throw new Error(`${name}: invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    if (!value || typeof value !== 'object') {
        throw new Error(`${name}: expected object or JSON string`);
    }

    return value;
}

function parse_block(block_input, { parse_embedded_transactions = true } = {}) {
    const envelope = parse_json_input(block_input, 'block');
    const block = typeof envelope.json === 'string'
        ? parse_json_input(envelope.json, 'block.json')
        : envelope.block && typeof envelope.block === 'object'
            ? envelope.block
            : envelope;
    const header = envelope.block_header ?? block.block_header ?? {};
    const height = Number(header.height ?? envelope.height ?? block.height ?? 0);
    const timestamp = Number(header.timestamp ?? envelope.timestamp ?? block.timestamp ?? 0);
    const transaction_hashes = Array.isArray(envelope.tx_hashes)
        ? envelope.tx_hashes
        : Array.isArray(block.tx_hashes)
            ? block.tx_hashes
            : [];
    const transactions = parse_embedded_transactions && Array.isArray(block.transactions)
        ? block.transactions.map((transaction) => parse_transaction(transaction, {
            block_height: height,
            block_timestamp: timestamp,
        }))
        : [];
    const miner_transaction = block.miner_tx
        ? parse_transaction(block.miner_tx, {
            block_height: height,
            block_timestamp: timestamp,
        })
        : null;

    return Object.freeze({
        height,
        hash: header.hash ?? envelope.block_hash ?? block.hash ?? null,
        previous_hash: header.prev_hash ?? block.prev_id ?? block.previous_hash ?? null,
        timestamp,
        transaction_hashes: Object.freeze([...transaction_hashes]),
        miner_transaction,
        transactions: Object.freeze(transactions),
        raw: block,
    });
}

export { parse_block };
