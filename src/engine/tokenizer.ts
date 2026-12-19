export interface TokenizerJson {
	model: { vocab: Record<string, number> };
	added_tokens: { id: number; content: string; special: boolean }[];
}

/** A SentencePiece-style BPE tokenizer with byte fallback. */
export class Tokenizer {
	private readonly pieces: string[] = [];
	private readonly special = new Set<number>();
	private readonly ids: Record<string, number>;
	/** What the model's word timings tell apart: the pieces in order, without case and punctuation. */
	private readonly classes = new Map<string, number>();

	constructor(json: TokenizerJson) {
		this.ids = json.model.vocab;
		for (const [piece, id] of Object.entries(this.ids)) this.pieces[id] = piece;
		for (const token of json.added_tokens) {
			this.pieces[token.id] = token.content;
			if (token.special) this.special.add(token.id);
		}
		this.pieces.forEach((piece, id) => {
			const plain = /^<.+>$/.test(piece) ? piece : simplify(piece); // <unk>, and single bytes such as <0x0A>
			const counts = plain && plain !== '▁' && (id === 0 || !this.special.has(id));
			if (counts && !this.classes.has(plain)) this.classes.set(plain, this.classes.size);
		});
	}

	/** The blank, which says that nothing new was said, comes last. */
	get timingClassCount(): number {
		return this.classes.size + 1;
	}

	id(piece: string): number {
		const id = this.ids[piece] ?? this.pieces.indexOf(piece);
		if (id < 0) throw new Error(`Token ${piece} is not in the vocabulary`);
		return id;
	}

	/** The timing classes of one word. Neighbouring pieces merge for as long as the vocabulary has them as one, lowest first. */
	timingClasses(word: string, startsAfterSpace: boolean): number[] {
		const pieces = [...(startsAfterSpace ? '▁' : ''), ...simplify(word).replaceAll('.', '')];
		for (;;) {
			const merged = pieces.map((piece, i) => this.ids[piece + (pieces[i + 1] ?? ' ')] ?? Infinity);
			const lowest = Math.min(...merged);
			if (lowest === Infinity) break;
			const at = merged.indexOf(lowest);
			pieces.splice(at, 2, pieces[at]! + pieces[at + 1]!);
		}
		return pieces.map((piece) => this.classes.get(piece)).filter((id) => id !== undefined);
	}

	decode(ids: number[]): string {
		const bytes: number[] = [];
		const encoder = new TextEncoder();
		for (const id of ids) {
			if (this.special.has(id)) continue;
			const piece = this.pieces[id] ?? '';
			const byte = /^<0x([0-9A-F]{2})>$/.exec(piece);
			if (byte) bytes.push(parseInt(byte[1]!, 16));
			else bytes.push(...encoder.encode(piece.replaceAll('▁', ' ')));
		}
		return new TextDecoder().decode(Uint8Array.from(bytes)).trim();
	}
}

function simplify(text: string): string {
	const folded = text.normalize('NFKC').toLowerCase().replaceAll('ß', 'ss').replaceAll('ς', 'σ');
	return folded.replace(/[\p{C}\p{P}\p{S}]/gu, (mark) => (mark === '▁' || mark === '.' ? mark : ''));
}
