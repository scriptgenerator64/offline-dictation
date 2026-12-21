/** Unzips gzipped bytes, or a stream of them, into a Response that reads them in whatever form is needed. */
export function gunzip(packed: Uint8Array<ArrayBuffer> | ReadableStream<Uint8Array<ArrayBuffer>>): Response {
	const stream = packed instanceof Uint8Array ? new Blob([packed]).stream() : packed;
	return new Response(stream.pipeThrough(new DecompressionStream('gzip')));
}
