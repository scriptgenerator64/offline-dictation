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

/** Like put(), in a whole note, one text after another. */
function putAll(note: string, ...texts: string[]): string {
	return texts.reduce((now, text) => {
		const [before = '', after = ''] = now.split('|');
		const lines = before.split('\n');
		const [rest = '', below = ''] = after.split('\n');
		const { added, cursor } = fit(lines.at(-1)!, rest, text, { above: lines.at(-2) ?? '', below });
		return `${before}${added.slice(0, cursor)}|${added.slice(cursor)}${after}`;
	}, note);
}

test('where a paragraph starts, a blank line keeps the text apart from the next one', () => {
	const said = ['One said.', 'Two said.', 'Three said.'];
	const all = 'One said. Two said. Three said.|';
	for (const next of ['Second paragraph.', '3. third', '[^1]: note', '    code', '**Bold** start', '#tag', '---']) {
		for (const above of ['', 'First.\n\n', '# Title\n']) {
			assert.equal(putAll(`${above}|${next}`, ...said), `${above}${all}\n\n${next}`);
			assert.equal(putAll(`${above}|\n${next}`, ...said), `${above}${all}\n\n${next}`);
		}
	}
	for (const next of ['# Title', '- item', '- [ ] task', '* item', '1. one', '> quote', '```js']) {
		assert.equal(putAll(`|${next}`, ...said), `${all}\n${next}`);
		assert.equal(putAll(`|\n${next}`, ...said), `${all}\n${next}`);
	}
	assert.equal(putAll('|\n\nNext.', ...said), `${all}\n\nNext.`);
});

test('between lines that follow each other, the text is one more line', () => {
	assert.equal(putAll('First.\n|Second.', 'Hello there.'), 'First.\nHello there.|\nSecond.');
	assert.equal(putAll('First.\n|\nSecond.', 'Hello there.'), 'First.\nHello there.|\nSecond.');
	assert.equal(putAll('First.\n|\n---', 'Hello there.'), 'First.\nHello there.|\n\n---');
});

test('a heading: the first text is the heading, the next goes under it', () => {
	assert.equal(putAll('# |', 'Shopping list.', 'Buy milk.', 'And eggs.'), '# Shopping list\nBuy milk. And eggs.|');
	assert.equal(putAll('## Ideas|\nOld text.', 'A new one.'), '## Ideas\nA new one.|\n\nOld text.');
	assert.equal(putAll('## Ideas|\n- old', 'A new one.'), '## Ideas\nA new one.|\n- old');
	assert.equal(putAll('# Trip to |', 'The coast.'), '# Trip to the coast|');
	assert.equal(putAll('# |', 'What now?'), '# What now?|');
	assert.equal(putAll('# |', 'One thing. Then another.'), '# One thing. Then another.|');
	assert.equal(putAll('# Trip to| in May', 'The U.S.'), '# Trip to the U.S.| in May');
	assert.equal(putAll('#tag|', 'Hello there.'), '#tag hello there.|');
	// A table cell has no lines around it, and must never get a line break.
	assert.equal(put('# of people|', 'Twelve.'), '# of people twelve.|');
});

test('an abbreviation keeps its capitals', () => {
	assert.equal(put('Trade between|', 'U.S. and Canada.'), 'Trade between U.S. and Canada.|');
});

test('a space before a tag, an embed, or formatting that opens', () => {
	assert.equal(put('Buy milk |#shopping', 'And eggs.'), 'Buy milk and eggs |#shopping');
	assert.equal(put('See |![[photo.png]]', 'The photo.'), 'See the photo |![[photo.png]]');
	assert.equal(put('See |_this_', 'Hello there.'), 'See hello there |_this_');
	assert.equal(put('**A** and |**B**', 'Also this.'), '**A** and also this |**B**');
	assert.equal(put('Say |"hi"', 'Something like.'), 'Say something like |"hi"');
});

test('no space before a mark that ends a word, or formatting that closes', () => {
	assert.equal(put('It is **very|** good.', 'Very nice.'), 'It is **very very nice|** good.');
	assert.equal(put('It is ==very|== good.', 'Very nice.'), 'It is ==very very nice|== good.');
	assert.equal(put('Equation $x plus|$ here', 'Y squared.'), 'Equation $x plus y squared|$ here');
	assert.equal(put('He said "fine|"', 'And left.'), 'He said "fine and left|"');
	assert.equal(put('Apples|, pears', 'And bananas.'), 'Apples and bananas|, pears');
	assert.equal(put('Wow|!', 'That is great.'), 'Wow that is great|!');
	assert.equal(put('Some (notes|)', 'And more.'), 'Some (notes and more|)');
});

test('an abbreviation keeps its full stop mid-line', () => {
	assert.equal(put('We flew to| last year.', 'The U.S.'), 'We flew to the U.S.| last year.');
});

test('a sentence that ends in a link or formatting is still unfinished', () => {
	assert.equal(put('Met with [[Sarah]]|', 'And we discussed the budget.'), 'Met with [[Sarah]] and we discussed the budget.|');
	assert.equal(put('It is **very**|', 'Very nice.'), 'It is **very** very nice.|');
	assert.equal(put('- [x] |', 'Call the bank.'), '- [x] Call the bank.|');
	assert.equal(put('> [!note] |', 'Remember this.'), '> [!note] Remember this.|');
});

test('a space before formatting, a bullet or a price, whatever came before on the line', () => {
	assert.equal(put('* See |**B**', 'Also this.'), '* See also this |**B**');
	assert.equal(put('Lunch $12, dinner about |$40', 'Maybe.'), 'Lunch $12, dinner about maybe |$40');
});

test('between empty marks, as after Toggle bold, the text goes inside them', () => {
	assert.equal(put('This is **|**', 'Hello there.'), 'This is **Hello there.|**');
	assert.equal(put('Mark ==|==', 'Important.'), 'Mark ==Important.|==');
	assert.equal(put('Say "|"', 'Hello.'), 'Say "Hello.|"');
});
