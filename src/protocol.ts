import type { TranscribeOptions, Transcript } from './engine/nano.ts';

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
	/** How much of the model download is done, from 0 to 1. */
	| { downloaded: number };

export function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/** What the model hears: mono samples at this rate. */
export const SAMPLE_RATE = 16000;

export const LANGUAGES = {
	ar: 'Arabic',
	zh: 'Chinese',
	nl: 'Dutch',
	en: 'English',
	fr: 'French',
	de: 'German',
	el: 'Greek',
	it: 'Italian',
	ja: 'Japanese',
	ko: 'Korean',
	pl: 'Polish',
	pt: 'Portuguese',
	es: 'Spanish',
	vi: 'Vietnamese',
} as const;
