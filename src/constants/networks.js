const networks = Object.freeze({
    mainnet: Object.freeze({
        name: 'mainnet',
        address_prefix_decimal: 268449688,
        decimals: 10,
        default_rpc_url: 'http://127.0.0.1:17402',
        default_mixin: 6,
        unlock_confirmations: 10,
    }),
});

function get_network(network = 'mainnet') {
    const normalized_network = String(network).trim().toLowerCase();
    const configuration = networks[normalized_network];

    if (!configuration) {
        throw new Error(`unsupported Safex network: ${network}`);
    }

    return configuration;
}

export {
    networks,
    get_network,
};
