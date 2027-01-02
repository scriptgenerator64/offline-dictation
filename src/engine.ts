import workerSource from 'inline:./engine/worker.ts';
import { apiVersion, type App } from 'obsidian';
import runtime from 'runtime:wasm';
import { gunzip } from './gzip.ts';
import type { TranscribeOptions, Transcript } from './engine/nano.ts';
import { messageOf, type ModelName, type RequestMessage, type Requests, type RequestType, type ResponseMessage } from './protocol.ts';

/**
 * Looking for a graphics processor can freeze the window for two seconds, only to find none.
 * This remembers the version of Obsidian that found none, so that only a new version looks again.
 */
const NO_GPU: Record<ModelName, string> = { nano: 'offline-dictation-no-gpu', full: 'offline-dictation-no-gpu-full' };
/**
 * Phones end an app that uses too much memory, without a word. This is set while the big model has yet to prove
 * itself, so if it is still there when the plugin starts, the big model took Obsidian down with it.
 */
const TRYING = 'offline-dictation-trying';
const CLOSED = 'The speech engine was closed';
const OFF = 'The plugin was turned off';

type Pending = { resolve: (value: never) => void; reject: (error: Error) => void };

/** Owns the worker that holds the model. Closing it is the only way to give its memory back. */
export class Engine {
	onDownload: (done: number) => void = () => {};
	/** The big model failed, and Nano has taken over. */
	onFallBack: () => void = () => {};
	private model: ModelName = 'nano';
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
		if (this.off) return Promise.reject(new Error(OFF));
		const worker = (this.worker ??= this.start());
		const id = this.nextId++;
		return new Promise((resolve, reject) => {
			this.pending.set(id, { resolve, reject });
			worker.postMessage({ id, type, params } satisfies RequestMessage<T>, transfer);
		});
	}

	use(model: ModelName): void {
		if (model === this.model) return;
		this.close(); // Before the change, as it looks at the model.
		this.model = model;
	}

	/** Whether Obsidian closed the last time the big model was tried. Answers yes only once. */
	diedTrying(): boolean {
		const died = this.app.loadLocalStorage(TRYING) !== null;
		this.proven();
		return died;
	}

	/** For when Obsidian closes the normal way, or the big model works. */
	proven(): void {
		this.app.saveLocalStorage(TRYING, null);
	}

	/** An engine that failed starts again from nothing, so a second try is worth it: on the CPU, and with Nano. */
	async transcribe(audio: Float32Array, options: TranscribeOptions): Promise<Transcript> {
		const { model } = this;
		return this.attempt(audio, options, true).catch((error) => {
			// Another model took over in the meantime. Nothing failed, so this starts afresh with that one.
			if (model !== this.model) return this.transcribe(audio, options);
			// Closed on purpose, so nothing failed here either, and a second try would start the engine again.
			if (this.off || messageOf(error) === CLOSED) throw error;
			if (model === 'full') {
				this.use('nano');
				this.onFallBack();
			}
			return this.attempt(audio, options, false);
		});
	}

	/** One try, without the safety net. */
	async attempt(audio: Float32Array, options: TranscribeOptions, tryGpu: boolean): Promise<Transcript> {
		await this.load(tryGpu);
		const transcript = await this.request('transcribe', { audio, options });
		if (this.model === 'full') this.proven();
		return transcript;
	}

	/** Loads the model, or returns the load that is already under way or done. */
	load(tryGpu = true): Promise<void> {
		if (this.loading) return this.loading;
		if (this.off) return Promise.reject(new Error(OFF)); // Before it notes that the big model is being tried.
		const { model } = this;
		const gpu = tryGpu && this.app.loadLocalStorage(NO_GPU[model]) !== apiVersion;
		if (model === 'full') this.app.saveLocalStorage(TRYING, true);
		const start = async (gpu: boolean): Promise<void> => {
			const wasm = await unpackRuntime();
			// Closed while unpacking: a request now would start a new worker that nobody is waiting for.
			if (this.loading !== loading) throw new Error(CLOSED);
			const inVain = await this.request('load', { model, runtime: wasm, gpu }, [wasm]);
			if (!inVain) return;
			// Not tried again until Obsidian updates: each try costs time and memory.
			this.app.saveLocalStorage(NO_GPU[model], apiVersion);
			this.stop(CLOSED); // After a GPU that failed, ONNX Runtime can hang on the CPU too, unless it starts from nothing.
			return start(false);
		};
		const loading: Promise<void> = start(gpu).catch((error) => {
			if (this.loading === loading) this.loading = undefined;
			throw error;
		});
		return (this.loading = loading);
	}

	close(reason = CLOSED): void {
		if (this.loading && this.model === 'full') this.proven();
		this.loading = undefined;
		this.stop(reason);
	}

	private stop(reason: string): void {
		this.worker?.terminate();
		URL.revokeObjectURL(this.url);
		this.worker = undefined;
		for (const { reject } of this.pending.values()) reject(new Error(reason));
		this.pending.clear();
	}

	/** For when the plugin is turned off. Work that is still under way would start the engine again. */
	turnOff(): void {
		this.off = true;
		this.close(OFF);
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
async function unpackRuntime(): Promise<ArrayBuffer> {
	const binary = atob(runtime());
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return (await gunzip(bytes)).buffer;
}
