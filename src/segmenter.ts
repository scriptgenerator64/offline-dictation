import { SAMPLE_RATE } from './engine/features.ts';

const PIECE = 15 * SAMPLE_RATE;
const SEARCH = 5 * SAMPLE_RATE;
const WINDOW = SAMPLE_RATE / 10;
const LEAD_IN = 4 * SAMPLE_RATE;
/** More than anyone says during the lead-in. */
const LEAD_IN_WORDS = 20;

/**
 * Splits a live recording, so that most of it is transcribed by the time the speaker stops.
 * It cuts at the quietest moment of the last five seconds. The next piece starts a little earlier,
 * so that the model hears how the sentence began. join() takes out the words that were heard twice.
 */
export class Segmenter {
	private chunks: Float32Array[] = [];
	private length = 0;
	private leadIn = 0;
	private readonly emit: (audio: Float32Array) => void;

	constructor(emit: (audio: Float32Array) => void) {
		this.emit = emit;
	}

	push(audio: Float32Array): void {
		this.chunks.push(audio);
		this.length += audio.length;
		if (this.length < this.leadIn + PIECE) return;
		const all = concat(this.chunks);
		const cut = quietest(all, all.length - SEARCH);
		this.emit(all.slice(0, cut));
		const rest = all.slice(cut - LEAD_IN);
		this.chunks = [rest];
		this.length = rest.length;
		this.leadIn = LEAD_IN;
	}

	finish(): void {
		if (this.length > this.leadIn) this.emit(concat(this.chunks));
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

/**
 * Joins the texts of the pieces. The end of one and the start of the next are the same words, heard twice,
 * so it passes from one to the other in the middle of the words they share.
 */
export function join(texts: string[]): string {
	return texts.reduce((before, after) => {
		const a = words(before).slice(-LEAD_IN_WORDS);
		const b = words(after).slice(0, LEAD_IN_WORDS);
		const [from, to] = overlap(a, b) ?? [];
		return from && to ? before.slice(0, from.index) + after.slice(to.index) : append(before, after);
	}, '');
}

/** Puts a space between two texts, except after Chinese or Japanese. */
export function append(before: string, after: string): string {
	const space = !before || !after || /[\s\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]$/.test(before) ? '' : ' ';
	return before + space + after;
}

interface Word {
	text: string;
	index: number;
}

function words(text: string): Word[] {
	return [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)]
		.filter(({ isWordLike }) => isWordLike)
		.map(({ segment, index }) => ({ text: segment.toLowerCase(), index }));
}

/**
 * Lines up the end of `a` with the start of `b`, the way DNA is assembled from overlapping reads: a word they share
 * counts for the match, and any other word counts against it. Only the first word of `b` is let off, as the cut may
 * go through it. Returns the middle shared word, as it is in each, or nothing if too little is shared, as when the
 * speaker paused for the whole lead-in.
 */
function overlap(a: Word[], b: Word[]): [Word, Word] | undefined {
	type Match = { score: number; shared: [Word, Word][] };
	const better = (x: Match, y: Match) => (y.score > x.score ? y : x);
	const skip = ({ score, shared }: Match): Match => ({ score: score - 1, shared });
	// row[j] is the best match between the words of `a` so far and the first j words of `b`.
	let row: Match[] = [{ score: 0, shared: [] }, ...b.map((_, j) => ({ score: -j - 1, shared: [] }))];
	for (const x of a) {
		const next: Match[] = [{ score: 0, shared: [] }];
		b.forEach((y, j) => {
			const both = row[j]!;
			const matched = x.text === y.text ? { score: both.score + 1, shared: [...both.shared, [x, y] as [Word, Word]] } : j === 0 ? both : skip(both);
			next.push(better(better(matched, skip(row[j + 1]!)), skip(next[j]!)));
		});
		row = next;
	}
	const { score, shared } = row.reduce(better);
	return score > 0 ? shared[shared.length >> 1] : undefined;
}
