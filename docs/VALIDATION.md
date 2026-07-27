# Validation

Automated validation covers:

- canonical SWIF vector restoration;
- deterministic key and address reproduction;
- address checksum rejection;
- amount conversion;
- transaction parsing and output classification;
- wallet-owned output detection and key-image derivation;
- default mixin 6 and caller-defined mixin transaction signing;
- rejection of ring-member and key-offset counts that do not match the selected mixin;
- UTXO selection;
- package exports.

