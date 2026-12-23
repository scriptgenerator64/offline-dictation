import type { InferenceSession, Tensor, TypedTensor } from 'onnxruntime-common';
import { align } from './align.ts';
import { type LANGUAGES, SAMPLE_RATE } from '../protocol.ts';
import { logMel, MEL_BINS } from './features.ts';
import type { Tokenizer } from './tokenizer.ts';

export type Language = (typeof LANGUAGES)[number] | 'auto';
type Style = 'clean' | 'verbatim';

export interface TranscribeOptions {
	language: Language;
	style: Style;
}

export interface Transcript {
	text: string;
	/** Where each word begins and ends in the text, and when its middle was said. */
	words: { at: number; end: number; seconds: number }[];
	/** Length of the audio. */
	seconds: number;
}

const KV_HEADS = 4;
const HEAD_DIM = 128;
const MAX_TOKENS = 512;
/** Length of one frame of the word timings. */
const FRAME_SECONDS = 0.08;

type TensorConstructor = typeof Tensor;

/** Cohere Transcribe 2, Nano or not: one encoder pass, then greedy decoding with a KV cache. */
export class Nano {
	private readonly TensorClass: TensorConstructor;
	private readonly encoder: InferenceSession;
	private readonly decoder: InferenceSession;
	private readonly tokenizer: Tokenizer;
	private readonly layers: number;

	constructor(
		TensorClass: TensorConstructor,
		encoder: InferenceSession,
		decoder: InferenceSession,
		tokenizer: Tokenizer,
		layers: number,
	) {
		this.TensorClass = TensorClass;
		this.encoder = encoder;
		this.decoder = decoder;
		this.tokenizer = tokenizer;
		this.layers = layers;
	}

	/** `audio` is mono 16 kHz, at most 35 seconds. */
	async transcribe(recording: Float32Array, { language, style }: TranscribeOptions): Promise<Transcript> {
		// Given a fraction of a second, the model writes "Yeah." or "Thank you." whatever it hears.
		const audio = new Float32Array(Math.max(recording.length, SAMPLE_RATE));
		audio.set(recording);
		const { data, frames } = logMel(audio);

		const { timestamp_logprobs: timings, ...encoded } = await this.encoder.run(
			{ input_features: new this.TensorClass('float32', data, [1, frames, MEL_BINS]) },
			['timestamp_logprobs', ...Array.from({ length: this.layers }, (_, i) => [`cross_k_${i}`, `cross_v_${i}`]).flat()],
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
		for (let i = 0; i < this.layers; i++) {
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
			for (let i = 0; i < this.layers; i++) {
				past[`past_k_${i}`] = output[`present_k_${i}`]!;
				past[`past_v_${i}`] = output[`present_v_${i}`]!;
			}
			const scores = (output['logits'] as TypedTensor<'float32'>).data;
			const next = argmax(scores);
			if (Number.isNaN(scores[next])) throw new Error('The model gave no usable answer'); // A broken GPU can answer with NaN, not an error.
			if (next === end) break;
			tokens.push(next);
			input = [next];
		}
		const text = this.tokenizer.decode(tokens);
		const words = this.time(text, hushMuted(audio, (timings as TypedTensor<'float32'>).data, this.tokenizer.timingClassCount));
		for (const tensor of [...Object.values(past), ...Object.values(encoded), timings!]) tensor.dispose();
		return { text, words, seconds: recording.length / SAMPLE_RATE };
	}

	private time(text: string, scores: Float32Array): Transcript['words'] {
		const words = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].filter(({ isWordLike }) => isWordLike);
		let end = 0;
		const timed = words.map(({ segment, index }) => {
			const between = text.slice(end, index);
			end = index + segment.length;
			const opening = /[\p{Ps}\p{Pi}"¿¡]*$/u.exec(between)![0];
			return { at: index - opening.length, end, classes: this.tokenizer.timingClasses(segment, index === 0 || /\s/.test(between)) };
		});
		const frames = align(scores, this.tokenizer.timingClassCount, timed.flatMap(({ classes }) => classes));
		return timed.flatMap(({ at, end, classes }) => {
			const own = frames.splice(0, classes.length);
			return own.length ? [{ at, end, seconds: ((own[0]! + own.at(-1)!) / 2 + 0.5) * FRAME_SECONDS }] : [];
		});
	}
}

/** Quieter than any room, in RMS: a muted microphone, or one that a noise gate holds at zero. */
const MUTED = 10 ** (-75 / 20);

/**
 * Marks frames of a muted microphone as the blank. The word timings would otherwise put the last words before it
 * inside it, and join() would then write some twice or leave them out.
 */
function hushMuted(audio: Float32Array, scores: Float32Array, classes: number): Float32Array {
	const hop = SAMPLE_RATE * FRAME_SECONDS;
	for (let t = 0; t < scores.length / classes; t++) {
		const frame = audio.subarray(t * hop, (t + 1) * hop);
		if (frame.length && frame.reduce((sum, x) => sum + x * x, 0) >= MUTED ** 2 * frame.length) continue;
		scores.fill(-1e4, t * classes, (t + 1) * classes - 1);
		scores[(t + 1) * classes - 1] = 0; // The blank is the last class.
	}
	return scores;
}

function argmax(values: Float32Array): number {
	let best = 0;
	for (let i = 1; i < values.length; i++) if (values[i]! > values[best]!) best = i;
	return best;
}
