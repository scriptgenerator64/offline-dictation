import { gunzip } from '../gzip.ts';
import type { ModelName } from '../protocol.ts';

/**
 * The weights of the models, downloaded once into the app's private storage (OPFS).
 * They stay out of the vault, so they are never synced. Runs in a worker only.
 */
const SOURCES: Record<ModelName, string> = {
	nano: 'https://huggingface.co/coedsterm3/cohere-transcribe-2-nano-parts/resolve/49375b009965d324d09312cde06f9b08237cb8b6',
	full: 'https://huggingface.co/coedsterm3/cohere-transcribe-2-parts/resolve/4a208d4aea60185bff3a2502a8c8416fc1bf5192',
};

/** File sizes in bytes. */
const FILES: Record<ModelName, Record<string, number>> = {
	nano: { 'decoder_int8.onnx': 92517497, 'encoder_q4.onnx': 240120365 },
	full: { 'full_decoder_int8.onnx': 277352448, 'full_encoder_q4.onnx': 1266173818 },
};

/** What a model's download transfers. */
export const DOWNLOAD_BYTES: Record<ModelName, number> = { nano: 255770780, full: 1222150363 };

const bytesOf = (model: ModelName) => Object.values(FILES[model]).reduce((sum, size) => sum + size, 0);
const FOLDER = 'offline-dictation';
/** Each file is hosted in parts of this size, gzipped one by one. Made by scripts/make-model-parts.py. */
const PART = 8 * 1024 * 1024;
const STALLED_MS = 30_000;

async function folder(): Promise<FileSystemDirectoryHandle> {
	return (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER, { create: true });
}

/** Which models are complete, and what all files take, unfinished downloads included. Unlike the rest, this also works outside a worker. */
export async function onDevice(): Promise<{ installed: Record<ModelName, boolean>; bytes: number }> {
	const installed = { nano: true, full: true };
	let bytes = 0;
	const dir = await folder().catch(() => undefined);
	for (const model of ['nano', 'full'] as const) {
		for (const [name, size] of Object.entries(FILES[model])) {
			const file = await dir?.getFileHandle(name).then((handle) => handle.getFile()).catch(() => undefined);
			bytes += file?.size ?? 0;
			if (file?.size !== size) installed[model] = false;
		}
	}
	return { installed, bytes };
}

export async function removeAll(): Promise<void> {
	const dir = await folder();
	for (const name of Object.values(FILES).flatMap((files) => Object.keys(files))) await dir.removeEntry(name).catch(() => {});
}

/** Downloads what is missing, and reports how much of everything is there, from 0 to 1. */
export async function install(model: ModelName, onProgress: (done: number) => void): Promise<void> {
	if (typeof DecompressionStream === 'undefined' || !navigator.storage?.getDirectory) throw new Error(TOO_OLD);
	const dir = await folder();
	let before = 0;
	for (const [name, size] of Object.entries(FILES[model])) {
		await download(dir, `${SOURCES[model]}/${name}`, name, size, (bytes) => onProgress((before + bytes) / bytesOf(model)));
		before += size;
	}
}

/** Engines from before 2023 lack what the model needs, so it would download for nothing. */
export const TOO_OLD = 'The software is too old';

/**
 * Phones drop connections whenever the app leaves the screen, so a download that stops
 * carries on with the part it was at. It gives up when one part fails five times.
 */
async function download(dir: FileSystemDirectoryHandle, url: string, name: string, total: number, onBytes: (bytes: number) => void): Promise<void> {
	const file = await (await dir.getFileHandle(name, { create: true })).createSyncAccessHandle();
	try {
		if (typeof file.getSize() !== 'number') throw new Error(TOO_OLD); // Older engines answer with a Promise.
		if (file.getSize() > total) file.truncate(0); // Not this model's file, so it starts again.
		for (let failures = 0; file.getSize() < total; ) {
			const number = Math.floor(file.getSize() / PART);
			const at = number * PART;
			const size = Math.min(PART, total - at);
			let part: Uint8Array;
			try {
				part = new Uint8Array(await fetchPart(`${url}.${number}.gz`, (done) => onBytes(at + done * size)));
				if (part.length !== size) throw new Error(`Part ${number} of ${name} has the wrong size`);
				failures = 0;
			} catch (error) {
				if (++failures === 5) throw error;
				await new Promise((resolve) => self.setTimeout(resolve, 2000));
				continue;
			}
			// A full disk writes only some of the part, without an error, so the same part would come again forever.
			if (file.write(part, { at }) !== size) {
				file.truncate(at);
				throw new Error('Not enough free space on this device');
			}
		}
	} finally {
		file.close();
	}
}

/** Fetches and unpacks one part. A connection that goes silent is cut, so that it can be made again. */
async function fetchPart(url: string, onProgress: (done: number) => void): Promise<ArrayBuffer> {
	const connection = new AbortController();
	const stalled = () => connection.abort(new Error('The connection went silent'));
	let timer = self.setTimeout(stalled, STALLED_MS);
	try {
		const response = await fetch(url, { signal: connection.signal });
		if (!response.ok || !response.body) throw new Error(`The server answered ${response.status}`);
		const length = Number(response.headers.get('Content-Length')) || PART;
		let received = 0;
		const watch = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
			transform(chunk, controller) {
				self.clearTimeout(timer);
				timer = self.setTimeout(stalled, STALLED_MS);
				received += chunk.length;
				onProgress(received / length);
				controller.enqueue(chunk);
			},
		});
		return await gunzip(response.body.pipeThrough(watch)).arrayBuffer(); // Fails if the part is incomplete or damaged.
	} finally {
		self.clearTimeout(timer);
	}
}

/**
 * A stand-in for a Uint8Array of the whole file that reads ranges on demand.
 * ONNX Runtime only asks external data for its length and for one tensor at a time,
 * so the weights never sit in JavaScript memory as well as in the runtime.
 */
export async function openLazily(name: string): Promise<{ data: Uint8Array; close: () => void }> {
	// Read-only lets two open vaults load at once, where the browser supports it.
	const file = await (await folder()).getFileHandle(name);
	const handle = await file.createSyncAccessHandle({ mode: 'read-only' });
	const size = handle.getSize();
	const data = new Proxy(new Uint8Array(0), {
		get(target, key) {
			if (key === 'length' || key === 'byteLength') return size;
			if (key === 'subarray') {
				return (begin: number, end: number) => {
					const range = new Uint8Array(end - begin);
					handle.read(range, { at: begin });
					return range;
				};
			}
			const value: unknown = Reflect.get(target, key, target);
			return typeof value === 'function' ? (value.bind(target) as unknown) : value;
		},
	});
	return { data, close: () => handle.close() };
}
