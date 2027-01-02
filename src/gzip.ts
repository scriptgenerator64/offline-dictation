/** Unzips gzipped bytes, or a stream of them. Without a Response, which workers lack where Obsidian's installer is old. */
export async function gunzip(packed: Uint8Array<ArrayBuffer> | ReadableStream<Uint8Array<ArrayBuffer>>): Promise<Uint8Array<ArrayBuffer>> {
	const stream = packed instanceof Uint8Array ? new Blob([packed]).stream() : packed;
	const reader = stream.pipeThrough(new DecompressionStream('gzip')).getReader();
	const chunks: Uint8Array<ArrayBuffer>[] = [];
	for (let next = await reader.read(); !next.done; next = await reader.read()) chunks.push(next.value);
	return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
