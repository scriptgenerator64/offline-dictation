import type { TranscribeOptions } from './engine/nano.ts';

export type Device = 'gpu' | 'cpu';

/** What the model download transfers. It unpacks to 333 MB. */
export const DOWNLOAD_BYTES = 255770780;

export interface Requests {
	install: { params: undefined; result: void };
	remove: { params: undefined; result: void };
	/** Takes ONNX Runtime's WebAssembly file. */
	load: { params: ArrayBuffer; result: { device: Device } };
	transcribe: {
		params: { audio: Float32Array; options: TranscribeOptions };
		result: string;
	};
}

export type RequestType = keyof Requests;

export interface RequestMessage<T extends RequestType = RequestType> {
	id: number;
	type: T;
	params: Requests[T]['params'];
}

export type ResponseMessage =
	| { id: number; result: unknown }
	| { id: number; error: string }
	| { downloaded: number };
