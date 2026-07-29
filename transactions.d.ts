export type AssetType = 'cash' | 'token';
export type BigintLike = string | number | bigint;

export const DEFAULT_MIXIN: 6;
export const MIN_MIXIN: 1;
export const ASSET_CASH: 'cash';
export const ASSET_TOKEN: 'token';
export const OUT_TYPE_CASH: 0;
export const OUT_TYPE_TOKEN: 1;
export const SAFEX_ATOMIC_UNIT: bigint;

export function normalize_mixin(value?: number, name?: string): number;
export function mixin_to_ring_size(mixin?: number): number;
export function ring_size_to_mixin(ring_size: number): number;
export function assert_ring_size_matches_mixin(
    ring_size: number,
    mixin: number,
    name?: string,
): number;

export interface AssetAmounts {
    asset_type?: AssetType;
    assetType?: AssetType;
    amount?: BigintLike;
    token_amount?: BigintLike;
    tokenAmount?: BigintLike;
}

export interface NormalizedAssetAmounts {
    asset_type: AssetType;
    amount: bigint;
    token_amount: bigint;
}

export interface PreparedTransactionInput extends AssetAmounts {
    key_image: string;
    key_offsets: BigintLike[];
    ring_pubs: string[];
    real_index: number;
    x_real: string;
}

export interface PreparedTransactionOutput extends AssetAmounts {
    out_pub_key?: string;
    recipient_spend_pub?: string;
    recipient_view_pub?: string;
    is_change?: boolean;
}

export interface PreparedSpend {
    version?: number;
    unlock_time?: BigintLike;
    mixin?: number;
    fee?: BigintLike;
    extra_hex?: string;
    tx_pub_key?: string;
    tx_sec_key?: string;
    inputs: PreparedTransactionInput[];
    outputs: PreparedTransactionOutput[];
}

export interface AssetConservation {
    cash_inputs: bigint;
    cash_outputs: bigint;
    token_inputs: bigint;
    token_outputs: bigint;
    fee: bigint;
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
    conservation: {
        cash_inputs: string;
        cash_outputs: string;
        token_inputs: string;
        token_outputs: string;
        fee: string;
    };
    tx_json: Record<string, unknown>;
}

export function normalize_asset_type(
    value?: AssetType | string | null,
    amounts?: { amount?: BigintLike; token_amount?: BigintLike },
): AssetType;
export function normalize_asset_amounts(
    record?: AssetAmounts,
    name?: string,
): NormalizedAssetAmounts;
export function assert_positive_asset_amount(
    record: AssetAmounts,
    name?: string,
): NormalizedAssetAmounts;
export function assert_whole_token_amount(value: BigintLike, name?: string): bigint;
export function get_input_variant_tag(asset_type: AssetType): string;
export function get_output_variant_tag(asset_type: AssetType): string;
export function get_daemon_output_type(asset_type: AssetType): 0 | 1;
export function assert_asset_conservation(options: {
    inputs: AssetAmounts[];
    outputs: AssetAmounts[];
    expected_fee?: BigintLike | null;
}): AssetConservation;
export function build_input_json_variant(input: Record<string, unknown>): Record<string, unknown>;
export function build_output_json_target(output: Record<string, unknown>): Record<string, string>;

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
export function calculate_fee(options: Record<string, BigintLike>): bigint;
export function quantize_up(value: BigintLike, mask: BigintLike): bigint;
export function decompose_change(options: Record<string, BigintLike>): Record<string, unknown>;
export function decompose_amount_into_digits(
    amount: BigintLike,
    dust_threshold?: BigintLike,
): bigint[];
export function select_utxos_smart(options: Record<string, unknown>): Record<string, unknown>;
export function build_extra_with_tx_pub_key(transaction_public_key: string): string;
export function serialize_input_v1(input: Record<string, unknown>): string;
export function serialize_output_v1(output: Record<string, unknown>): string;
export function serialize_tx_prefix_v1(options: Record<string, unknown>): Record<string, string>;
export function serialize_signatures_v1(signatures: unknown[]): string;
