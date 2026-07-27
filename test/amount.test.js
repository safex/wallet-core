import assert from 'node:assert/strict';
import test from 'node:test';
import { atomic_to_sfx, sfx_to_atomic } from '../src/index.js';

test('converts SFX atomic amounts exactly', () => {
    assert.equal(sfx_to_atomic('1.25'), '12500000000');
    assert.equal(atomic_to_sfx('12500000000'), '1.25');
});
