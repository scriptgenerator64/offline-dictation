import { SAMPLE_RATE } from './engine/features.ts';

const MAX = 15 * SAMPLE_RATE;
const SEARCH = 5 * SAMPLE_RATE;
const WINDOW = SAMPLE_RATE / 10;

/**
 * Splits a live recording, so that most of it is transcribed by the time the speaker stops.
 * Cuts at the quietest moment of the last five seconds, as Cohere's own preprocessing does.
 */
export class Segmenter {
	private chunks: Float32Array[] = [];
	private length = 0;
	private readonly emit: (audio: Float32Array) => void;

	constructor(emit: (audio: Float32Array) => void) {
		this.emit = emit;
	}

	push(audio: Float32Array): void {
		this.chunks.push(audio);
		this.length += audio.length;
		if (this.length < MAX) return;
		const all = concat(this.chunks);
		const cut = quietest(all, all.length - SEARCH);
		this.emit(all.slice(0, cut));
		this.chunks = [all.slice(cut)];
		this.length = all.length - cut;
	}

	finish(): void {
		if (this.length > 0) this.emit(concat(this.chunks));
	}
}

export function concat(chunks: Float32Array[]): Float32Array {
	const all = new Float32Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
	let at = 0;
	for (const chunk of chunks) {
		all.set(chunk, at);
		at += chunk.length;
	}
	return all;
}

function quietest(audio: Float32Array, from: number): number {
	let best = from;
	let lowest = Infinity;
	for (let at = from; at + WINDOW <= audio.length; at += WINDOW) {
		const energy = audio.subarray(at, at + WINDOW).reduce((sum, x) => sum + x * x, 0);
		if (energy < lowest) [best, lowest] = [at + WINDOW / 2, energy];
	}
	return best;
}

/** Joins texts with a space, except after Chinese or Japanese. */
export function join(texts: string[]): string {
	return texts
		.filter((text) => text !== '')
		.reduce((all, text) => (all === '' || /[\s\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]$/.test(all) ? all + text : `${all} ${text}`), '');
}
