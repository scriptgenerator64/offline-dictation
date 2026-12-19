/** Encodes mono samples as a 16-bit WAV file. */
export function encodeWav(chunks: Float32Array[], sampleRate: number): ArrayBuffer {
	const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
	const view = new DataView(new ArrayBuffer(44 + length * 2));
	const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
	text(0, 'RIFF');
	view.setUint32(4, 36 + length * 2, true);
	text(8, 'WAVEfmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true); // PCM
	view.setUint16(22, 1, true); // Mono
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	text(36, 'data');
	view.setUint32(40, length * 2, true);
	let at = 44;
	for (const chunk of chunks) {
		for (const sample of chunk) {
			view.setInt16(at, Math.max(-1, Math.min(1, sample)) * 32767, true);
			at += 2;
		}
	}
	return view.buffer;
}
