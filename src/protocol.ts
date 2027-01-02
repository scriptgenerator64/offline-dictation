import type { TranscribeOptions, Transcript } from './engine/nano.ts';

/** Cohere Transcribe 2 Nano and Cohere Transcribe 2. The big one needs more memory and time, and makes fewer mistakes. */
export type ModelName = 'nano' | 'full';

export interface Requests {
	install: { params: ModelName; result: void };
	remove: { params: undefined; result: void };
	/** Takes the model, ONNX Runtime's WebAssembly file, and whether to look for a graphics processor. If that was in vain, it says so and loads nothing. */
	load: { params: { model: ModelName; runtime: ArrayBuffer; gpu: boolean }; result: boolean };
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
	/** How much of the model download is done, from 0 to 1. */
	| { downloaded: number };

export function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/** What the model hears: mono samples at this rate. */
export const SAMPLE_RATE = 16000;

export const LANGUAGES = ['ar', 'zh', 'nl', 'en', 'fr', 'de', 'el', 'it', 'ja', 'ko', 'pl', 'pt', 'es', 'vi'] as const;
