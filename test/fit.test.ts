import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fit } from '../src/segmenter.ts';

/** The line with the text put in where `|` is, and `|` where the cursor ends. */
function put(withCursor: string, text: string): string {
	const at = withCursor.indexOf('|');
	const line = withCursor.slice(0, at);
	const rest = withCursor.slice(at + 1);
	const { added, cursor } = fit(line, rest, text);
	return line + added.slice(0, cursor) + '|' + added.slice(cursor) + rest;
}

test('after a finished sentence, the text is a sentence of its own', () => {
	assert.equal(put('I like it.|', 'Hello there.'), 'I like it. Hello there.|');
	assert.equal(put('I like it. |', 'Hello there.'), 'I like it. Hello there.|');
	assert.equal(put('Really?|', 'Yes.'), 'Really? Yes.|');
	assert.equal(put('- 10:30 |', 'Called the bank.'), '- 10:30 Called the bank.|');
	assert.equal(put('- [ ] |', 'Call the bank.'), '- [ ] Call the bank.|');
});

test('after an unfinished sentence, the text carries it on', () => {
	assert.equal(put('The main reason is|', "That it's faster."), "The main reason is that it's faster.|");
	assert.equal(put('However, |', 'We should go.'), 'However, we should go.|');
	assert.equal(put('We went to| and bought milk.', 'The store.'), 'We went to the store| and bought milk.');
	assert.equal(put('I saw a dog|.', 'And a cat.'), 'I saw a dog and a cat|.');
});

test('a word with a capital of its own keeps it', () => {
	assert.equal(put('So basically, |', 'I think we should go.'), 'So basically, I think we should go.|');
	assert.equal(put('Then|', "I'm off."), "Then I'm off.|");
	assert.equal(put('We asked|', 'NASA.'), 'We asked NASA.|');
	assert.equal(put('It is on|', 'GitHub.'), 'It is on GitHub.|');
});

test('questions, exclamations and ellipses keep their marks', () => {
	assert.equal(put('He asked| and left.', 'Why not?'), 'He asked why not?| and left.');
	assert.equal(put('And then| it ended.', 'Nothing...'), 'And then nothing...| it ended.');
});

test('at the start of a line that has text, the text gets a line of its own', () => {
	assert.equal(put('|# Title', 'Hello there.'), 'Hello there.|\n# Title');
	assert.equal(put('|Second paragraph.', 'Hello there.'), 'Hello there.|\nSecond paragraph.');
	assert.equal(put('|', 'Hello there.'), 'Hello there.|');
});

test('Chinese and Japanese: no spaces, and no full stop mid-sentence', () => {
	assert.equal(put('你好。|', '大家好。'), '你好。大家好。|');
	assert.equal(put('我们去了|商店。', '附近的。'), '我们去了附近的|商店。');
});

test('before a table or a line of dashes, the text gets a blank line too', () => {
	assert.deepEqual(fit('', '| Date | Thing |', 'Hello there.'), { added: 'Hello there.\n\n', cursor: 'Hello there.'.length });
	assert.deepEqual(fit('', '---', 'Hello there.'), { added: 'Hello there.\n\n', cursor: 'Hello there.'.length });
	assert.deepEqual(fit('', '- item', 'Hello there.'), { added: 'Hello there.\n', cursor: 'Hello there.'.length });
});

test('an abbreviation keeps its capitals', () => {
	assert.equal(put('Trade between|', 'U.S. and Canada.'), 'Trade between U.S. and Canada.|');
});
