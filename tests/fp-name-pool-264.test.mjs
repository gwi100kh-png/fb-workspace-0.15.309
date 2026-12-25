import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FP_NAMES} from '../src/fp-names.mjs';

test('264: all 100 names remain unique and exactly two words', () => {
 assert.equal(FP_NAMES.length, 100);
 assert.equal(new Set(FP_NAMES).size, 100);
 for (const name of FP_NAMES) {
  assert.match(name, /^[A-Za-z]+ [A-Za-z]+$/, `Expected two words: ${name}`);
 }
});
test('264: last character of the second word was removed from the supplied names', () => {
 assert.equal(FP_NAMES[0], 'Open Horizo');
 assert.equal(FP_NAMES[78], 'Maple Lan');
 assert.equal(FP_NAMES[91], 'Coastal Livin');
 assert.equal(FP_NAMES[97], 'Shared Journe');
 assert.equal(FP_NAMES[99], 'Pleasant Compan');
});
