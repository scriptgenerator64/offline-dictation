import assert from 'node:assert/strict';
import { test } from 'node:test';
import { align } from '../src/engine/align.ts';

/** Log-probabilities for frames that each sound like one class, written as in "a a . b" with . for the blank. */
function scores(frames: string): Float32Array {
	const classes = ['a', 'b', 'c', '.'];
	return Float32Array.from(frames.split(' ').flatMap((heard) => classes.map((name) => Math.log(name === heard ? 0.91 : 0.03))));
}

test('finds the middle of each sound', () => {
	assert.deepEqual(align(scores('. . a a a . . b . c'), 4, [0, 1, 2]), [3, 7, 9]);
});

test('tells a repeated sound apart by the blank between', () => {
	assert.deepEqual(align(scores('a a . a . .'), 4, [0, 0]), [0.5, 3]);
});

test('places a word that was not heard between its neighbours', () => {
	const [first, missing, last] = align(scores('a . . . . b'), 4, [0, 2, 1]);
	assert.equal(first, 0);
	assert.equal(last, 5);
	assert.ok(missing! > 0 && missing! < 5);
});

test('gives up on more labels than frames, and on none', () => {
	assert.deepEqual(align(scores('a b'), 4, [0, 1, 2]), []);
	assert.deepEqual(align(scores('a b'), 4, []), []);
});
