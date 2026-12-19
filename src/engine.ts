import workerSource from 'inline:./engine/worker.ts';
import runtime from 'runtime:wasm';
import { gunzip } from './gzip.ts';
import type { RequestMessage, Requests, RequestType, ResponseMessage } from './protocol.ts';

type Pending = { resolve: (value: never) => void; reject: (error: Error) => void };

/** Owns the worker that holds the model. Closing it is the only way to give its memory back. */
export class Engine {
	onDownload: (bytes: number) => void = () => {};
	private worker: Worker | undefined;
	private url = '';
	private loading: Promise<Requests['load']['result']> | undefined;
	private readonly pending = new Map<number, Pending>();
	private nextId = 0;

	request<T extends RequestType>(type: T, params: Requests[T]['params'], transfer: Transferable[] = []): Promise<Requests[T]['result']> {
		const worker = (this.worker ??= this.start());
		const id = this.nextId++;
		return new Promise((resolve, reject) => {
			this.pending.set(id, { resolve, reject });
			worker.postMessage({ id, type, params } satisfies RequestMessage<T>, transfer);
		});
	}

	/** Loads the model, or returns the load that is already under way or done. */
	load(): Promise<Requests['load']['result']> {
		this.loading ??= unpackRuntime()
			.then((wasm) => this.request('load', wasm, [wasm]))
			.catch((error) => {
				this.loading = undefined;
				throw error;
			});
		return this.loading;
	}

	close(reason = 'The speech engine was closed'): void {
		this.worker?.terminate();
		URL.revokeObjectURL(this.url);
		this.worker = undefined;
		this.loading = undefined;
		for (const { reject } of this.pending.values()) reject(new Error(reason));
		this.pending.clear();
	}

	private start(): Worker {
		// The address stays valid while the worker lives, as ONNX Runtime starts its threads from it.
		this.url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
		const worker = new Worker(this.url, { type: 'module' });
		worker.onmessage = ({ data }: MessageEvent<ResponseMessage>) => {
			if ('downloaded' in data) return this.onDownload(data.downloaded);
			const request = this.pending.get(data.id);
			this.pending.delete(data.id);
			if ('error' in data) request?.reject(new Error(data.error));
			else request?.resolve(data.result as never);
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
	return gunzip(new Blob([bytes]).stream());
}
