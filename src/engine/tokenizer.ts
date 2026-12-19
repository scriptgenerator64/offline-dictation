export interface TokenizerJson {
	model: { vocab: Record<string, number> };
	added_tokens: { id: number; content: string; special: boolean }[];
}

/** Decode-only view of a SentencePiece-style BPE tokenizer with byte fallback. */
export class Tokenizer {
	private readonly pieces: string[] = [];
	private readonly special = new Set<number>();
	private readonly ids: Record<string, number>;

	constructor(json: TokenizerJson) {
		this.ids = json.model.vocab;
		for (const [piece, id] of Object.entries(this.ids)) this.pieces[id] = piece;
		for (const token of json.added_tokens) {
			this.pieces[token.id] = token.content;
			if (token.special) this.special.add(token.id);
		}
	}

	id(piece: string): number {
		const id = this.ids[piece] ?? this.pieces.indexOf(piece);
		if (id < 0) throw new Error(`Token ${piece} is not in the vocabulary`);
		return id;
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
