import assert from 'node:assert/strict';
import { test } from 'node:test';
import { concat, join, Segmenter } from '../src/segmenter.ts';

const RATE = 16000;
const tone = (seconds: number) => Float32Array.from({ length: seconds * RATE }, (_, i) => 0.1 * Math.sin(i / 5));

function split(audio: Float32Array): Float32Array[] {
	const pieces: Float32Array[] = [];
	const segmenter = new Segmenter((piece) => pieces.push(piece));
	for (let i = 0; i < audio.length; i += 128) segmenter.push(audio.slice(i, i + 128));
	segmenter.finish();
	return pieces;
}

test('keeps every sample, in order', () => {
	const audio = tone(40);
	assert.deepEqual(concat(split(audio)), audio);
});

test('cuts inside the pause', () => {
	const [first] = split(concat([tone(12), new Float32Array(RATE / 2), tone(10)]));
	const seconds = first!.length / RATE;
	assert.ok(seconds > 12 && seconds < 12.5, `cut at ${seconds} s`);
});

test('joins with spaces, except after Chinese and Japanese', () => {
	assert.equal(join(['Hello.', '', 'World.']), 'Hello. World.');
	assert.equal(join(['你好。', '世界。']), '你好。世界。');
});
