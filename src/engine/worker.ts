import * as ort from 'onnxruntime-web/webgpu';
import decoderIndex from '../../assets/decoder_int8.index.gz';
import encoderIndex from '../../assets/encoder_q4.index.gz';
import tokenizerJson from '../../assets/tokenizer.json.gz';
import { gunzip } from '../gzip.ts';
import { DOWNLOAD_BYTES, type RequestMessage, type Requests, type RequestType, type ResponseMessage } from '../protocol.ts';
import { type FileName, install, openLazily, removeAll } from './files.ts';
import { Nano } from './nano.ts';
import { Tokenizer, type TokenizerJson } from './tokenizer.ts';

/**
 * ONNX Runtime reserves 4 GB of shared memory for its heap, which iPhones refuse
 * ("RangeError: Out of memory"). We need about 550 MB, so reserve far less.
 */
const NativeMemory = WebAssembly.Memory;
WebAssembly.Memory = class extends NativeMemory {
	constructor(descriptor: WebAssembly.MemoryDescriptor) {
		const pages = 16384; // 1 GB
		super((descriptor.maximum ?? 0) > pages ? { ...descriptor, maximum: pages } : descriptor);
	}
};

// Threads need shared memory, which Obsidian has on computers and not on phones.
// Half the cores leaves the rest to Obsidian and to the recording.
ort.env.wasm.numThreads = typeof SharedArrayBuffer === 'undefined' ? 1 : Math.min(8, Math.ceil(navigator.hardwareConcurrency / 2));

type Device = 'gpu' | 'cpu';

let nano: Nano | undefined;

const unpack = (asset: Uint8Array<ArrayBuffer>) => gunzip(new Blob([asset]).stream());

/** `index` is the model without its weights, which point into the downloaded file. */
async function open(index: Uint8Array<ArrayBuffer>, name: FileName, device: Device): Promise<ort.InferenceSession> {
	const weights = await openLazily(name);
	try {
		return await ort.InferenceSession.create(new Uint8Array(await unpack(index)), {
			executionProviders: [device === 'gpu' ? 'webgpu' : 'wasm'],
			externalData: [{ path: name, data: weights.data }],
		});
	} finally {
		weights.close();
	}
}

async function load({ runtime, gpu }: Requests['load']['params']): Promise<boolean> {
	ort.env.wasm.wasmBinary = runtime;
	const tokenizer = new Tokenizer(JSON.parse(new TextDecoder().decode(await unpack(tokenizerJson))) as TokenizerJson);
	const start = async (device: Device) => {
		const sessions: ort.InferenceSession[] = [];
		try {
			sessions.push(await open(encoderIndex, 'encoder_q4.onnx', device));
			// The decoder takes many tiny steps, which the CPU does faster than a round trip to the GPU.
			sessions.push(await open(decoderIndex, 'decoder_int8.onnx', 'cpu'));
			const candidate = new Nano(ort.Tensor, sessions[0]!, sessions[1]!, tokenizer);
			// Compiles the GPU shaders, and proves that the device works before we rely on it.
			if (device === 'gpu') await candidate.transcribe(new Float32Array(16000), { language: 'en', style: 'clean' });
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
	install: () => install(reportDownload()),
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
		respond({ downloaded: done * DOWNLOAD_BYTES });
	};
}

// One request at a time, in order.
let queue: Promise<void> = Promise.resolve();
const onRequest = ({ data: { id, type, params } }: MessageEvent<RequestMessage>) => {
	queue = queue.then(async () => {
		try {
			respond({ id, result: await (handlers[type] as (params: unknown) => Promise<unknown>)(params) });
		} catch (error) {
			respond({ id, error: error instanceof Error ? error.message : String(error) });
		}
	});
};

// ONNX Runtime starts each of its threads by loading this file again. Those copies take no requests.
if (!self.name.startsWith('em-pthread')) self.onmessage = onRequest;
