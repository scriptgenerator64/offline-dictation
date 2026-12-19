export function gunzip(packed: ReadableStream<Uint8Array<ArrayBuffer>>): Promise<ArrayBuffer> {
	return new Response(packed.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
