import { SAMPLE_RATE } from './protocol.ts';
import type { Transcript } from './engine/nano.ts';

const PIECE = 10 * SAMPLE_RATE;
const SEARCH = 5 * SAMPLE_RATE;
const WINDOW = SAMPLE_RATE / 10;
const LEAD_IN = 2 * SAMPLE_RATE;

/**
 * Splits a live recording, so that most of it is transcribed by the time the speaker stops.
 * It cuts at the quietest moment of the last five seconds. The next piece starts a little earlier,
 * so that the model hears how the sentence began. join() takes out what was heard twice.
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
 * Joins the texts of the pieces. What lies between the start of one piece and the end of the piece before was heard
 * twice. One hands over to the next in the middle of that, halfway between two words.
 */
export function join(pieces: Transcript[]): string {
	return pieces.reduce((text, piece, i) => {
		const before = pieces[i - 1];
		if (!before) return piece.text;
		// A piece that heard nothing in the part it shares with the one before takes nothing over. The words the one
		// before has there were said earlier: the model times words before a long pause as if said at its end.
		if (!piece.words.some(({ seconds }) => seconds < LEAD_IN / SAMPLE_RATE)) {
			const rest = piece.text.slice(piece.words[0]?.at ?? piece.text.length);
			return text + gap(text, rest) + rest;
		}
		const starts = before.seconds - LEAD_IN / SAMPLE_RATE;
		const middle = before.seconds - LEAD_IN / SAMPLE_RATE / 2;
		const next = before.words.find(({ seconds }) => seconds >= middle);
		const last = before.words.filter(({ seconds }) => seconds < middle).at(-1);
		const seam = ((last?.seconds ?? 0) + (next?.seconds ?? before.seconds)) / 2;
		const first = piece.words.find(({ seconds }) => starts + seconds >= seam);
		if (!first) return text;
		const offset = text.length - before.text.length;
		const previous = piece.words[piece.words.indexOf(first) - 1];
		// What stands between the two words comes from this piece if it heard both. The one before may have ended with a
		// full stop only because nothing followed.
		if (previous && last && last.seconds >= starts) return text.slice(0, offset + last.end) + piece.text.slice(previous.end);
		const rest = piece.text.slice(first.at);
		return next ? text.slice(0, offset + next.at) + rest : text + gap(text, rest) + rest;
	}, '');
}

const HEADING = /^ {0,3}#{1,6}\s/;
/** What Markdown keeps apart from a line of text above it: a heading, a quote, a code block, or a list, unless it's numbered from another number than 1. */
const APART = /^ {0,3}(#{1,6}\s|>|```|~~~|([-*+]|1[.)])\s)/;

/**
 * What goes in at a cursor with `line` before it on its line and `rest` after it, and where in that the cursor ends.
 * `around` is the line above and the line below. A table cell has none, as a line break would end the table's row.
 * The model starts every text with a capital and ends it with a full stop, as it cannot see the note.
 */
export function fit(line: string, rest: string, text: string, around?: { above: string; below: string }): { added: string; cursor: number } {
	if (around && !rest && HEADING.test(line)) {
		// After a finished heading, the text goes under it. A space at the end, as in "# Trip to ", means there's more to come.
		if (/\S$/.test(line)) {
			const under = fit('', '', text, { above: line, below: around.below });
			return { added: `\n${under.added}`, cursor: under.cursor + 1 };
		}
		text = text.replace(/(?<![.。?!？！]\S*\s.*|[.。]\S*)[.。]$/u, ''); // A heading has no full stop, unless it's more than one sentence.
	}
	let said = text;
	// After an unfinished sentence, the text carries it on: no capital, unless the word has one of its own ("I",
	// "NASA", "GitHub"), and no full stop if the line goes on. The sentence may end in a link or formatting, as in
	// "[[Sarah]]" or "**very**", but not in a checkbox or callout such as "[x]".
	if (/[\p{L},，、،](\]\]|[*_=~`"”’)])*\s*$/u.test(line)) {
		said = said.replace(/^(?!I\b)\p{Lu}(?![\p{L}.]*\p{Lu})/u, (capital) => capital.toLowerCase());
		if (rest.trim()) said = said.replace(/(?<![.。]\S*)[.。]$/u, ''); // Not the dots of "..." or "U.S."
	}
	// No space after a formatting mark that opens, as in "**|**" after Toggle bold.
	const added = (/(^|\s)[*_=~`$"]+$/.test(line) ? '' : gap(line, said)) + said;
	// At the start of a line that has text, such as a heading, the text gets a line of its own instead of running into it.
	// Before a table, or a line of - or =, also a blank line: else the table would not show, and the line would make a heading of the text.
	// Where a paragraph starts, also before the next paragraph, or the two would be one.
	if (!line) {
		const after = rest || (around?.below ?? '');
		const opens = around && (!around.above.trim() || HEADING.test(around.above));
		const blank = /^(\||[-=]+\s*$)/.test(after) || (opens && after.trim() && !APART.test(after));
		return { added: added + (rest ? '\n' : '') + (blank ? '\n' : ''), cursor: added.length };
	}
	// A space before what follows, unless it is a space, a mark that ends a word, or a formatting mark straight after a
	// word, which closes it: "==very|==" stays highlighted, while "See |==this==" gets its space.
	const closes = /\S$/.test(line) && /^[*_=~`$"]/.test(rest);
	const space = rest && !closes && !/^(\s|[.,;:?…]|!(?!\[)|[\p{Pe}\p{Pf}、。，．！？：；])/u.test(rest) ? gap(said, rest) : '';
	return { added: added + space, cursor: added.length + space.length };
}

/** What belongs between two texts: a space, except after an opening bracket or quote, or Chinese or Japanese. */
export function gap(before: string, after: string): string {
	return !before || !after || /[\s\p{Ps}\p{Pi}\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]$/u.test(before) ? '' : ' ';
}
