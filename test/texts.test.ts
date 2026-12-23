import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TEXTS, type TextName } from '../src/texts.ts';

const blanks = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();

test('every translation has the same blanks to fill in as the English', () => {
	for (const [language, texts] of Object.entries(TEXTS)) {
		assert.deepEqual(Object.keys(texts), Object.keys(TEXTS.en!), language);
		for (const [name, text] of Object.entries(texts)) {
			assert.ok(text.trim(), `${language} ${name}`);
			assert.equal(blanks(text), blanks(TEXTS.en![name as TextName]), `${language} ${name}`);
		}
	}
});
