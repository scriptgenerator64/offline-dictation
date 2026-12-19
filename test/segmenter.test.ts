import assert from 'node:assert/strict';
import { test } from 'node:test';
import { append, concat, join, Segmenter } from '../src/segmenter.ts';

const RATE = 16000;
const LEAD_IN = 4 * RATE;
const tone = (seconds: number) => Float32Array.from({ length: seconds * RATE }, (_, i) => 0.1 * Math.sin(i / 5));

function split(audio: Float32Array): Float32Array[] {
	const pieces: Float32Array[] = [];
	const segmenter = new Segmenter((piece) => pieces.push(piece));
	for (let i = 0; i < audio.length; i += 128) segmenter.push(audio.slice(i, i + 128));
	segmenter.finish();
	return pieces;
}

test('a short recording stays whole', () => {
	const audio = tone(14);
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
	const [first] = split(concat([tone(12), new Float32Array(RATE / 2), tone(10)]));
	const seconds = first!.length / RATE;
	assert.ok(seconds > 12 && seconds < 12.5, `cut at ${seconds} s`);
});

test('a sentence that was cut reads as one', () => {
	assert.equal(
		join(['These are deep holes in the ground.', 'Hulls in the ground, said Glenn Cushing of the Survey.']),
		'These are deep holes in the ground, said Glenn Cushing of the Survey.',
	);
	assert.equal(join(['今天天气很好，我们去公园。', '很好，我们去公园散步吧。']), '今天天气很好，我们去公园散步吧。');
});

test('a word cut in half and a misheard one do not repeat the sentence', () => {
	assert.equal(join(['An association with the death drama.', 'Was the death trauma, as if the two were linked.']), 'An association with the death trauma, as if the two were linked.');
});

test('a chance match after a long pause takes no words away', () => {
	assert.equal(join(['I went to the store on the corner.', 'The weather is nice and the car is red.']), 'I went to the store on the corner. The weather is nice and the car is red.');
});

test('pieces without speech add nothing', () => {
	assert.equal(join(['', 'Hello.', '', 'World.', '']), 'Hello. World.');
});

test('text added to a note keeps every word of both', () => {
	assert.equal(append('I like it.', 'It is nice.'), 'I like it. It is nice.');
	assert.equal(append('I like ', 'it.'), 'I like it.');
	assert.equal(append('', 'Hello.'), 'Hello.');
	assert.equal(append('你好。', '世界。'), '你好。世界。');
});
