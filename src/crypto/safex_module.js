/* ESM wrapper around the CommonJS asm.js build */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// load the blob; Node knows .cjs means CommonJS even in an ESM project
const Module = require('./safex_module.raw.cjs');

export default Module;          // every ESM file imports this
