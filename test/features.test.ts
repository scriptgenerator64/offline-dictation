import assert from 'node:assert/strict';
import { test } from 'node:test';
import { logMel, MEL_BINS } from '../src/engine/features.ts';

test('a muted microphone still gives features that vary', () => {
	const { data, frames } = logMel(new Float32Array(16000));
	assert.equal(data.length, frames * MEL_BINS);
	assert.ok(data.every(Number.isFinite));
	assert.ok(new Set(data).size > 1000, 'digital silence must not reach the model as a constant');
});

test('the same audio gives the same features', () => {
	const audio = Float32Array.from({ length: 16000 }, (_, i) => 0.1 * Math.sin(i / 7));
	assert.deepEqual(logMel(audio), logMel(audio));
});
