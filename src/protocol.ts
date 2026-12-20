import type { TranscribeOptions, Transcript } from './engine/nano.ts';

/** What the model download transfers. It unpacks to 333 MB. */
export const DOWNLOAD_BYTES = 255770780;

export interface Requests {
	install: { params: undefined; result: void };
	remove: { params: undefined; result: void };
	/** Takes ONNX Runtime's WebAssembly file, and whether to look for a graphics processor. Says whether that was in vain. */
	load: { params: { runtime: ArrayBuffer; gpu: boolean }; result: boolean };
	transcribe: {
		params: { audio: Float32Array; options: TranscribeOptions };
		result: Transcript;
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
