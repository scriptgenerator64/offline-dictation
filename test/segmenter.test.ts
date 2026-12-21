import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Transcript } from '../src/engine/nano.ts';
import { concat, gap, join, Segmenter } from '../src/segmenter.ts';

const RATE = 16000;
const LEAD_IN = 2 * RATE;
const tone = (seconds: number) => Float32Array.from({ length: seconds * RATE }, (_, i) => 0.1 * Math.sin(i / 5));

function split(audio: Float32Array): Float32Array[] {
	const pieces: Float32Array[] = [];
	const segmenter = new Segmenter((piece) => pieces.push(piece));
	for (let i = 0; i < audio.length; i += 128) segmenter.push(audio.slice(i, i + 128));
	segmenter.finish();
	return pieces;
}

test('a short recording stays whole', () => {
	const audio = tone(9);
	assert.deepEqual(split(audio), [audio]);
});

test('each piece starts with the end of the one before, and nothing is lost', () => {
	const audio = tone(60);
	const pieces = split(audio);
	assert.ok(pieces.length > 3);
	assert.deepEqual(concat(pieces.map((piece, i) => (i === 0 ? piece : piece.slice(LEAD_IN)))), audio);
	for (let i = 1; i < pieces.length; i++) assert.deepEqual(pieces[i]!.slice(0, LEAD_IN), pieces[i - 1]!.slice(-LEAD_IN));
});

test('cuts inside the pause', () => {
	const [first] = split(concat([tone(7), new Float32Array(RATE / 2), tone(10)]));
	const seconds = first!.length / RATE;
	assert.ok(seconds > 7 && seconds < 7.5, `cut at ${seconds} s`);
});

/** A piece from its words with the second each was said at, as in "These@0.4 are@0.8". */
function piece(seconds: number, timed: string, separator = ' '): Transcript {
	const words: Transcript['words'] = [];
	let text = '';
	for (const part of timed ? timed.split(' ') : []) {
		const [word, at] = part.split('@') as [string, string];
		if (text) text += separator;
		words.push({ at: text.length, end: text.length + word.replace(/[.,，。]$/, '').length, seconds: Number(at) });
		text += word;
	}
	return { text, words, seconds };
}

test('a sentence that was cut reads as one', () => {
	const first = piece(8, 'These@5 are@5.4 deep@5.8 holes@6.2 in@6.6 the@6.9 ground.@7.5');
	// The second piece begins at 6 s, in the middle of "holes", and has no idea what that was.
	const second = piece(9, 'Hulls@0.2 in@0.6 the@0.9 ground,@1.5 said@2.3 Glenn@2.8');
	assert.equal(join([first, second]), 'These are deep holes in the ground, said Glenn');
	assert.equal(join([piece(8, '天气@5 很好，@6.3 公园。@7.4', ''), piece(9, '很好，@0.3 公园@1.4 散步。@2.6', '')]), '天气很好，公园散步。');
});

test('a pause before the cut does not end the sentence', () => {
	const first = piece(8, 'a@5 constant@5.6 temperature.@6.4');
	assert.equal(join([first, piece(9, 'Temperature,@0.4 but@2.6 is@2.9')]), 'a constant temperature, but is');
});

test('words that were heard differently are not repeated', () => {
	const first = piece(8, 'with@6.1 the@6.5 death@6.8 drama.@7.4');
	assert.equal(join([first, piece(9, 'Was@0.1 the@0.5 death@0.8 trauma,@1.4 as@2.2')]), 'with the death trauma, as');
});

test('the same word on both sides of a pause stays twice', () => {
	const first = piece(9, 'True,@4 agreed@4.6 Kaliko.@5.3');
	assert.equal(join([first, piece(9, 'Kaliko@3.1 went.@3.6')]), 'True, agreed Kaliko. Kaliko went.');
});

test('words timed into a pause stay with the piece that heard them', () => {
	const first = piece(7.05, "Here@0.2 and@0.64 don't@0.88 say@1.12 a@1.24 word@1.44 to@6.48 them.@6.76");
	assert.equal(join([first, piece(11.65, 'So@2.76 saying,@3.12 she@3.8')]), "Here and don't say a word to them. So saying, she");
});

test('a short last piece with nothing new takes nothing away', () => {
	const first = piece(8, 'in@6.6 the@6.9 ground.@7.5');
	assert.equal(join([first, piece(2.2, '')]), 'in the ground.');
	assert.equal(join([first, piece(2.2, 'the@0.9 ground.@1.5')]), 'in the ground.');
});

test('pieces without speech add nothing', () => {
	assert.equal(join([piece(8, ''), piece(9, 'Hello.@4'), piece(9, ''), piece(9, 'World.@5'), piece(3, '')]), 'Hello. World.');
});

test('puts a space between texts, except after Chinese and Japanese', () => {
	assert.equal(gap('I like it.', 'It is nice.'), ' ');
	assert.equal(gap('I like ', 'it.'), '');
	assert.equal(gap('', 'Hello.'), '');
	assert.equal(gap('你好。', '世界。'), '');
	assert.equal(gap('See (', 'below'), '');
	assert.equal(gap('Said “', 'yes'), '');
});
