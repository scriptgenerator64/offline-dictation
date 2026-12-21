import workerSource from 'inline:./engine/worker.ts';
import { apiVersion, type App } from 'obsidian';
import runtime from 'runtime:wasm';
import { gunzip } from './gzip.ts';
import type { RequestMessage, Requests, RequestType, ResponseMessage } from './protocol.ts';

/**
 * Looking for a graphics processor can freeze the window for two seconds, only to find none.
 * This remembers the version of Obsidian that found none, so that only a new version looks again.
 */
const NO_GPU = 'offline-dictation-no-gpu';
const CLOSED = 'The speech engine was closed';

type Pending = { resolve: (value: never) => void; reject: (error: Error) => void };

/** Owns the worker that holds the model. Closing it is the only way to give its memory back. */
export class Engine {
	onDownload: (done: number) => void = () => {};
	private worker: Worker | undefined;
	private url = '';
	private loading: Promise<void> | undefined;
	private readonly pending = new Map<number, Pending>();
	private nextId = 0;
	private off = false;
	private readonly app: App;

	constructor(app: App) {
		this.app = app;
	}

	request<T extends RequestType>(type: T, params: Requests[T]['params'], transfer: Transferable[] = []): Promise<Requests[T]['result']> {
		if (this.off) return Promise.reject(new Error('The plugin was turned off'));
		const worker = (this.worker ??= this.start());
		const id = this.nextId++;
		return new Promise((resolve, reject) => {
			this.pending.set(id, { resolve, reject });
			worker.postMessage({ id, type, params } satisfies RequestMessage<T>, transfer);
		});
	}

	/** Loads the model, or returns the load that is already under way or done. */
	load(tryGpu = true): Promise<void> {
		if (this.loading) return this.loading;
		const gpu = tryGpu && this.app.loadLocalStorage(NO_GPU) !== apiVersion;
		const loading: Promise<void> = unpackRuntime()
			.then((wasm) => {
				// Closed while unpacking: a request now would start a new worker that nobody is waiting for.
				if (this.loading !== loading) throw new Error(CLOSED);
				return this.request('load', { runtime: wasm, gpu }, [wasm]);
			})
			.then((inVain) => {
				if (inVain) this.app.saveLocalStorage(NO_GPU, apiVersion);
			})
			.catch((error) => {
				if (this.loading === loading) this.loading = undefined;
				throw error;
			});
		return (this.loading = loading);
	}

	close(reason = CLOSED): void {
		this.worker?.terminate();
		URL.revokeObjectURL(this.url);
		this.worker = undefined;
		this.loading = undefined;
		for (const { reject } of this.pending.values()) reject(new Error(reason));
		this.pending.clear();
	}

	/** For when the plugin is turned off. Work that is still under way would start the engine again. */
	turnOff(): void {
		this.off = true;
		this.close();
	}

	private start(): Worker {
		// The address stays valid while the worker lives, as ONNX Runtime starts its threads from it.
		this.url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
		const worker = new Worker(this.url, { type: 'module' });
		worker.onmessage = ({ data }: MessageEvent<ResponseMessage>) => {
			if ('downloaded' in data) return this.onDownload(data.downloaded);
			if ('error' in data) return this.close(data.error); // It may stay broken, so the next request gets a new one.
			this.pending.get(data.id)?.resolve(data.result as never);
			this.pending.delete(data.id);
		};
		worker.onerror = (event) => this.close(`The speech engine crashed: ${event.message || 'unknown error'}`);
		return worker;
	}
}

/** ONNX Runtime travels inside the plugin, so that the only download is the model's weights. */
function unpackRuntime(): Promise<ArrayBuffer> {
	const binary = atob(runtime());
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return gunzip(bytes).arrayBuffer();
}
