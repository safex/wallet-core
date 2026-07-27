export type SafexNetwork = 'mainnet';

export interface WalletIdentity {
    readonly network: SafexNetwork;
    readonly source: string;
    readonly deterministic_view_key: boolean;
    readonly private_spend_key: string;
    readonly private_view_key: string;
    readonly public_spend_key: string;
    readonly public_view_key: string;
    readonly address: string;
    readonly swif: string | null;
    readonly seed_phrase: string | null;
    readonly spend_sec: string;
    readonly view_sec: string;
    readonly spend_pub: string;
    readonly view_pub: string;
}

export interface PublicWalletIdentity {
    readonly network: SafexNetwork;
    readonly public_spend_key: string;
    readonly public_view_key: string;
    readonly address: string;
}

export function create_wallet_identity(options?: {
    network?: SafexNetwork;
    include_seed_phrase?: boolean;
}): WalletIdentity;

export function restore_wallet_identity_from_swif(options: {
    swif: string;
    expected_network?: SafexNetwork;
}): WalletIdentity;

export function restore_wallet_identity_from_spend_key(options: {
    private_spend_key?: string;
    spend_sec?: string;
    network?: SafexNetwork;
    include_seed_phrase?: boolean;
}): WalletIdentity;

export function restore_wallet_identity_from_keys(options: {
    private_spend_key?: string;
    private_view_key?: string;
    spend_sec?: string;
    view_sec?: string;
    network?: SafexNetwork;
}): WalletIdentity;

export function restore_wallet_identity_from_seed(options: {
    seed_phrase: string;
    network?: SafexNetwork;
}): WalletIdentity;

export function to_public_wallet_identity(identity: WalletIdentity): PublicWalletIdentity;

export function encode_wallet_address(options: {
    public_spend_key?: string;
    public_view_key?: string;
    spend_pub?: string;
    view_pub?: string;
    network?: SafexNetwork;
}): string;

export function decode_wallet_address(options: {
    address: string;
    network?: SafexNetwork;
}): PublicWalletIdentity & {
    readonly prefix_decimal: number;
    readonly spend_pub: string;
    readonly view_pub: string;
};

export function is_valid_wallet_address(address: string, options?: {
    network?: SafexNetwork;
}): boolean;

export function sfx_to_atomic(value: string | number, network?: SafexNetwork): string;
export function atomic_to_sfx(value: string | number | bigint, network?: SafexNetwork): string;
export function get_atomic_factor(network?: SafexNetwork): bigint;

export {
    decode_swif,
    derive_private_view_key,
    encode_swif,
    is_valid_private_spend_key,
    is_valid_swif,
    SWIF_PREFIX,
    SWIF_VERSION,
} from '@safex/swif';

export * from './parsing.js';
export * from './transactions.js';
export * from './crypto.js';
