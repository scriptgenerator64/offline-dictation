import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { Tokenizer, type TokenizerJson } from '../src/engine/tokenizer.ts';

const packed = readFileSync(new URL('../assets/tokenizer.json.gz', import.meta.url));
const tokenizer = new Tokenizer(JSON.parse(gunzipSync(packed).toString()) as TokenizerJson);

// Expected values come from the model's own alignment tokenizer.
test('derives the classes of the word timings from the vocabulary', () => {
	assert.equal(tokenizer.timingClassCount, 14965);
	assert.deepEqual(tokenizer.timingClasses('Glenn', true), [1738, 1292]);
	assert.deepEqual(tokenizer.timingClasses('München', true), [2796, 12475, 891]);
	assert.deepEqual(tokenizer.timingClasses('Straße', true), [916, 5020]);
	assert.deepEqual(tokenizer.timingClasses('οδός', true), [817, 12526, 6326]);
	assert.deepEqual(tokenizer.timingClasses('오늘', true), [4646]);
	assert.deepEqual(tokenizer.timingClasses('天气', false), [13066, 13923]);
});
