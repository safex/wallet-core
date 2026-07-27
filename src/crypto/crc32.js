const table = new Uint32Array(256);

for (let value = 0; value < 256; value += 1) {
    let remainder = value;

    for (let bit = 0; bit < 8; bit += 1) {
        remainder = (remainder & 1) !== 0
            ? (0xedb88320 ^ (remainder >>> 1))
            : (remainder >>> 1);
    }

    table[value] = remainder >>> 0;
}

function utf8_encode(value) {
    return new TextEncoder().encode(String(value));
}

function run(value) {
    let remainder = 0xffffffff;

    for (const byte of utf8_encode(value)) {
        remainder = table[(remainder ^ byte) & 0xff] ^ (remainder >>> 8);
    }

    return (remainder ^ 0xffffffff) >>> 0;
}

class Type {
    constructor() {
        this.remainder = 0xffffffff;
    }

    checksum() {
        return (this.remainder ^ 0xffffffff) >>> 0;
    }

    processString(value) {
        for (const byte of utf8_encode(value)) {
            this.remainder = table[(this.remainder ^ byte) & 0xff] ^ (this.remainder >>> 8);
        }
    }
}

const crc32 = {
    run,
    Utf8Encode: utf8_encode,
    table,
    Type,
};

export {
    run,
    utf8_encode as Utf8Encode,
    table,
    Type,
};

export default crc32;
