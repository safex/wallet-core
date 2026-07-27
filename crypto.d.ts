export function random_private_key(): string;
export function secret_key_to_public_key(private_key: string): string;
export function fast_hash(hex: string): string;
export function generate_key_derivation(public_key: string, private_key: string): string;
export function derive_output_public_key(
    derivation: string,
    output_index: number,
    public_spend_key: string,
): string;
export function derive_output_private_key(
    derivation: string,
    output_index: number,
    private_spend_key: string,
): string;
export function generate_key_image(public_output_key: string, private_output_key: string): string;
export function is_valid_private_scalar(private_key: string): boolean;
