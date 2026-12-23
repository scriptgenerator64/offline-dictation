import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Nano } from '../src/engine/nano.ts';

/** A model whose decoder always answers with these scores. Token 1 ends the text. */
function answering(...scores: number[]): Promise<{ text: string }> {
	const tensor = (data: Float32Array) => ({ data, dispose() {} });
	const encoder = { run: async () => ({ timestamp_logprobs: tensor(new Float32Array(0)) }) };
	const cache = Object.fromEntries([0, 1, 2, 3].flatMap((i) => [`present_k_${i}`, `present_v_${i}`]).map((name) => [name, tensor(new Float32Array(0))]));
	const decoder = { run: async () => ({ logits: tensor(Float32Array.from(scores)), ...cache }) };
	const tokenizer = { id: () => 1, decode: () => '', timingClassCount: 1, timingClasses: () => [] };
	const nano = new Nano(class { dispose() {} } as never, encoder as never, decoder as never, tokenizer as never, 4);
	return nano.transcribe(new Float32Array(16000), { language: 'en', style: 'clean' });
}

test('a model that answers with NaN has failed, rather than heard nothing', async () => {
	await assert.rejects(answering(NaN, NaN, NaN), /no usable answer/);
	assert.equal((await answering(0, 1, 0)).text, '');
});
