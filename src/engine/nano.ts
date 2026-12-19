import type { InferenceSession, Tensor, TypedTensor } from 'onnxruntime-common';
import { logMel, MEL_BINS, SAMPLE_RATE } from './features.ts';
import type { Tokenizer } from './tokenizer.ts';

export const LANGUAGES = {
	ar: 'Arabic',
	zh: 'Chinese',
	nl: 'Dutch',
	en: 'English',
	fr: 'French',
	de: 'German',
	el: 'Greek',
	it: 'Italian',
	ja: 'Japanese',
	ko: 'Korean',
	pl: 'Polish',
	pt: 'Portuguese',
	es: 'Spanish',
	vi: 'Vietnamese',
} as const;

export type Language = keyof typeof LANGUAGES | 'auto';
export type Style = 'clean' | 'verbatim';

export interface TranscribeOptions {
	language: Language;
	style: Style;
}

const LAYERS = 4;
const KV_HEADS = 4;
const HEAD_DIM = 128;
const MAX_TOKENS = 512;

type TensorConstructor = typeof Tensor;

/** Cohere Transcribe 2 Nano: one encoder pass, then greedy decoding with a KV cache. */
export class Nano {
	private readonly TensorClass: TensorConstructor;
	private readonly encoder: InferenceSession;
	private readonly decoder: InferenceSession;
	private readonly tokenizer: Tokenizer;

	constructor(
		TensorClass: TensorConstructor,
		encoder: InferenceSession,
		decoder: InferenceSession,
		tokenizer: Tokenizer,
	) {
		this.TensorClass = TensorClass;
		this.encoder = encoder;
		this.decoder = decoder;
		this.tokenizer = tokenizer;
	}

	/** `audio` is mono 16 kHz, at most 35 seconds. */
	async transcribe(recording: Float32Array, { language, style }: TranscribeOptions): Promise<string> {
		// Given a fraction of a second, the model writes "Yeah." or "Thank you." whatever it hears.
		const audio = new Float32Array(Math.max(recording.length, SAMPLE_RATE));
		audio.set(recording);
		const { data, frames } = logMel(audio);

		const encoded = await this.encoder.run(
			{ input_features: new this.TensorClass('float32', data, [1, frames, MEL_BINS]) },
			Array.from({ length: LAYERS }, (_, i) => [`cross_k_${i}`, `cross_v_${i}`]).flat(),
		);

		const end = this.tokenizer.id('<|endoftext|>');
		const prompt = [
			'▁',
			'<|startofcontext|>',
			'<|startoftranscript|>',
			'<|pnc|>',
			`<|${style}|>`,
			language === 'auto' ? '<|unklang|>' : `<|${language}|>`,
		].map((piece) => this.tokenizer.id(piece));

		let past: Record<string, Tensor> = {};
		for (let i = 0; i < LAYERS; i++) {
			for (const kind of ['k', 'v']) {
				past[`past_${kind}_${i}`] = new this.TensorClass('float32', new Float32Array(0), [1, KV_HEADS, 0, HEAD_DIM]);
			}
		}

		const tokens: number[] = [];
		let input = prompt;
		while (tokens.length < MAX_TOKENS) {
			const ids = new this.TensorClass('int64', BigInt64Array.from(input, BigInt), [1, input.length]);
			const output = await this.decoder.run({ input_ids: ids, ...past, ...encoded });
			for (const tensor of Object.values(past)) tensor.dispose();
			past = {};
			for (let i = 0; i < LAYERS; i++) {
				past[`past_k_${i}`] = output[`present_k_${i}`]!;
				past[`past_v_${i}`] = output[`present_v_${i}`]!;
			}
			const next = argmax((output['logits'] as TypedTensor<'float32'>).data);
			if (next === end) break;
			tokens.push(next);
			input = [next];
		}
		for (const tensor of [...Object.values(past), ...Object.values(encoded)]) tensor.dispose();

		return this.tokenizer.decode(tokens);
	}
}

function argmax(values: Float32Array): number {
	let best = 0;
	for (let i = 1; i < values.length; i++) if (values[i]! > values[best]!) best = i;
	return best;
}
