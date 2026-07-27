export const DEFAULT_MIXIN: 6;
export const MIN_MIXIN: 1;
export function normalize_mixin(value?: number, name?: string): number;
export function mixin_to_ring_size(mixin?: number): number;
export function ring_size_to_mixin(ring_size: number): number;
export function assert_ring_size_matches_mixin(
    ring_size: number,
    mixin: number,
    name?: string,
): number;

export interface PreparedTransactionInput {
    amount: string | number | bigint;
    key_image: string;
    key_offsets: Array<string | number | bigint>;
    ring_pubs: string[];
    real_index: number;
    x_real: string;
}

export interface PreparedTransactionOutput {
    amount: string | number | bigint;
    token_amount?: string | number | bigint;
    out_pub_key?: string;
    recipient_spend_pub?: string;
    recipient_view_pub?: string;
    is_change?: boolean;
}

export interface PreparedSpend {
    version?: number;
    unlock_time?: number | string | bigint;
    mixin?: number;
    extra_hex?: string;
    tx_pub_key?: string;
    tx_sec_key?: string;
    inputs: PreparedTransactionInput[];
    outputs: PreparedTransactionOutput[];
}

export interface BuiltTransaction {
    mixin: number;
    ring_size: number;
    tx_pub_key: string;
    tx_sec_key: string | null;
    tx_hash: string | null;
    extra_hex: string;
    prefix_hex: string;
    prefix_hash: string;
    signatures: Array<Array<{ c: string; r: string }>>;
    signatures_hex: string;
    raw_tx_hex: string;
    tx_json: Record<string, unknown>;
}

export function build_prepared_tx(prepared_spend: PreparedSpend): BuiltTransaction;
export function normalize_prepared_spend(prepared_spend: PreparedSpend): Record<string, unknown>;
export function derive_tx_output_key(options: Record<string, unknown>): Record<string, unknown>;
export function derive_tx_output_keys(options: Record<string, unknown>): Record<string, unknown>[];
export function generate_ring_signature_v1(
    prefix_hash_hex: string,
    ring_pubs: string[],
    key_image_hex: string,
    real_index: number,
    private_output_key: string,
): Array<{ c: string; r: string }>;
export function trace_verify_ring_signature_v1(
    prefix_hash_hex: string,
    ring_pubs: string[],
    key_image_hex: string,
    signatures: Array<{ c: string; r: string }>,
): boolean;
export function calculate_fee(options: Record<string, string | number | bigint>): bigint;
export function quantize_up(value: string | number | bigint, mask: string | number | bigint): bigint;
export function decompose_change(options: Record<string, string | number | bigint>): Record<string, unknown>;
export function decompose_amount_into_digits(
    amount: string | number | bigint,
    dust_threshold?: string | number | bigint,
): bigint[];
export function select_utxos_smart(options: Record<string, unknown>): Record<string, unknown>;
export function build_extra_with_tx_pub_key(transaction_public_key: string): string;
export function serialize_tx_prefix_v1(options: Record<string, unknown>): Record<string, string>;
export function serialize_signatures_v1(signatures: unknown[]): string;
