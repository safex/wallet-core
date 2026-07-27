export interface ParsedOutput {
    readonly index: number;
    readonly asset_type: 'cash' | 'token';
    readonly amount_atomic: string;
    readonly token_amount: string;
    readonly target_key: string | null;
    readonly raw: unknown;
}

export interface ParsedTransaction {
    readonly txid: string | null;
    readonly version: number;
    readonly unlock_time: string;
    readonly transaction_public_key: string | null;
    readonly inputs: readonly unknown[];
    readonly outputs: readonly ParsedOutput[];
    readonly extra: unknown;
    readonly block_height: number | null;
    readonly block_timestamp: number | null;
    readonly in_pool: boolean | null;
    readonly raw: Record<string, unknown>;
}

export interface OwnedOutput {
    readonly txid: string | null;
    readonly output_index: number;
    readonly asset_type: 'cash' | 'token';
    readonly amount_atomic: string;
    readonly token_amount: string;
    readonly transaction_public_key: string;
    readonly target_key: string;
    readonly derivation: string;
    readonly public_output_key: string;
    readonly private_output_key: string | null;
    readonly key_image: string | null;
    readonly block_height: number | null;
    readonly block_timestamp: number | null;
}

export function parse_transaction(
    transaction: string | Record<string, unknown>,
    metadata?: Record<string, unknown>,
): ParsedTransaction;

export function parse_block(
    block: string | Record<string, unknown>,
    options?: { parse_embedded_transactions?: boolean },
): Readonly<Record<string, unknown>>;

export function extract_transaction_public_key(transaction: Record<string, unknown>): string | null;
export function classify_transaction_output(output: Record<string, unknown>): ParsedOutput;
export function get_output_target_key(output: Record<string, unknown>): string | null;
export function detect_owned_outputs(options: {
    transaction: ParsedTransaction | string | Record<string, unknown>;
    public_spend_key: string;
    private_view_key: string;
    private_spend_key?: string | null;
}): OwnedOutput[];
