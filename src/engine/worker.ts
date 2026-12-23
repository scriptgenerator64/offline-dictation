import * as ort from 'onnxruntime-web/webgpu';
import decoderIndex from '../../assets/decoder_int8.index.gz';
import encoderIndex from '../../assets/encoder_q4.index.gz';
import fullDecoderIndex from '../../assets/full_decoder_int8.index.gz';
import fullEncoderIndex from '../../assets/full_encoder_q4.index.gz';
import tokenizerJson from '../../assets/tokenizer.json.gz';
import { gunzip } from '../gzip.ts';
import { messageOf, type RequestMessage, type Requests, type RequestType, type ResponseMessage } from '../protocol.ts';
import { install, openLazily, removeAll } from './files.ts';
import { Nano } from './nano.ts';
import { Tokenizer, type TokenizerJson } from './tokenizer.ts';

/** Each model without its weights, which point into the downloaded files, and how much memory to reserve for it. */
const MODELS = {
	nano: { encoder: encoderIndex, encoderFile: 'encoder_q4.onnx', decoder: decoderIndex, decoderFile: 'decoder_int8.onnx', layers: 4, gigabytes: 1 },
	full: { encoder: fullEncoderIndex, encoderFile: 'full_encoder_q4.onnx', decoder: fullDecoderIndex, decoderFile: 'full_decoder_int8.onnx', layers: 8, gigabytes: 3 },
};

/**
 * ONNX Runtime reserves 4 GB of shared memory for its heap, which iPhones refuse
 * ("RangeError: Out of memory"). Nano needs about 550 MB and the big model 1.8 GB, so reserve less.
 */
let gigabytes = 1;
const NativeMemory = WebAssembly.Memory;
WebAssembly.Memory = class extends NativeMemory {
	constructor(descriptor: WebAssembly.MemoryDescriptor) {
		const reserve = (most: number) => ({ ...descriptor, maximum: Math.min(descriptor.maximum ?? 65536, most * 16384) });
		try {
			super(reserve(gigabytes));
		} catch {
			super(reserve(Math.min(gigabytes, 2))); // The most that a phone may grant.
		}
	}
};

// Threads need shared memory, which Obsidian has on computers and not on phones.
// Half the cores leaves the rest to Obsidian and to the recording.
ort.env.wasm.numThreads = typeof SharedArrayBuffer === 'undefined' ? 1 : Math.min(8, Math.ceil(navigator.hardwareConcurrency / 2));

type Device = 'gpu' | 'cpu';

let nano: Nano | undefined;

async function open(index: Uint8Array<ArrayBuffer>, name: string, device: Device): Promise<ort.InferenceSession> {
	const weights = await openLazily(name);
	try {
		return await ort.InferenceSession.create(new Uint8Array(await gunzip(index).arrayBuffer()), {
			executionProviders: [device === 'gpu' ? 'webgpu' : 'wasm'],
			externalData: [{ path: name, data: weights.data }],
		});
	} finally {
		weights.close();
	}
}

async function load({ model, runtime, gpu }: Requests['load']['params']): Promise<boolean> {
	const { encoder, encoderFile, decoder, decoderFile, layers } = MODELS[model];
	gigabytes = MODELS[model].gigabytes; // ONNX Runtime makes its heap once, with the first session.
	ort.env.wasm.wasmBinary = runtime;
	const tokenizer = new Tokenizer((await gunzip(tokenizerJson).json()) as TokenizerJson);
	const start = async (device: Device) => {
		const sessions: ort.InferenceSession[] = [];
		try {
			sessions.push(await open(encoder, encoderFile, device));
			// The decoder takes many tiny steps, which the CPU does faster than a round trip to the GPU.
			sessions.push(await open(decoder, decoderFile, 'cpu'));
			const candidate = new Nano(ort.Tensor, sessions[0]!, sessions[1]!, tokenizer, layers);
			// Compiles the GPU shaders, and proves that the device works before we rely on it.
			if (device === 'gpu') await candidate.transcribe(new Float32Array(), { language: 'en', style: 'clean' });
			nano = candidate;
		} catch (error) {
			await Promise.allSettled(sessions.map((session) => session.release())); // Or a failed GPU would keep its memory.
			throw error;
		}
	};
	// A GPU that is missing or fails is not tried again until Obsidian updates: each try costs time and memory.
	const adapter = gpu ? await navigator.gpu?.requestAdapter().catch(() => null) : undefined;
	const onGpu = !!adapter && (await start('gpu').then(() => true, () => false));
	if (!onGpu) await start('cpu');
	return gpu && !onGpu;
}

const handlers: { [T in RequestType]: (params: Requests[T]['params']) => Promise<Requests[T]['result']> } = {
	install: (model) => install(model, reportDownload()),
	remove: removeAll,
	load,
	transcribe: ({ audio, options }) => {
		if (!nano) throw new Error('The speech model is not loaded');
		return nano.transcribe(audio, options);
	},
};

const respond = (message: ResponseMessage) => self.postMessage(message);

/** A few times a second is enough for a progress bar. */
function reportDownload(): (done: number) => void {
	let last = 0;
	return (done) => {
		if (performance.now() - last < 250) return;
		last = performance.now();
		respond({ downloaded: done });
	};
}

// One request at a time, in order.
let queue: Promise<void> = Promise.resolve();
const onRequest = ({ data: { id, type, params } }: MessageEvent<RequestMessage>) => {
	queue = queue.then(async () => {
		try {
			respond({ id, result: await (handlers[type] as (params: unknown) => Promise<unknown>)(params) });
		} catch (error) {
			respond({ id, error: messageOf(error) });
		}
	});
};

// ONNX Runtime starts each of its threads by loading this file again. Those copies take no requests.
if (!self.name.startsWith('em-pthread')) self.onmessage = onRequest;
