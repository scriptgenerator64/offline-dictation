/**
 * Log-mel features for Cohere Transcribe 2, matching CohereAsrFeatureExtractor in
 * Hugging Face transformers.
 */
import { SAMPLE_RATE } from '../protocol.ts';
export const MEL_BINS = 128;

const N_FFT = 512;
const WINDOW = 400;
const HOP = 160;
const PREEMPHASIS = 0.97;
const DITHER = 1e-5;
const LOG_GUARD = 2 ** -24;
const STD_EPSILON = 1e-5;
const FREQ_BINS = N_FFT / 2 + 1;

// Symmetric Hann window, centred inside the FFT frame.
const window = new Float32Array(N_FFT);
for (let i = 0; i < WINDOW; i++) {
	window[(N_FFT - WINDOW) / 2 + i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WINDOW - 1));
}

const cosTable = new Float64Array(N_FFT / 2);
const sinTable = new Float64Array(N_FFT / 2);
for (let i = 0; i < N_FFT / 2; i++) {
	cosTable[i] = Math.cos((2 * Math.PI * i) / N_FFT);
	sinTable[i] = Math.sin((2 * Math.PI * i) / N_FFT);
}

const bitReversed = new Uint16Array(N_FFT);
for (let i = 0, bits = Math.log2(N_FFT); i < N_FFT; i++) {
	for (let b = 0; b < bits; b++) if (i & (1 << b)) bitReversed[i]! |= 1 << (bits - 1 - b);
}

/** In-place radix-2 FFT. Input must already be in bit-reversed order. */
function fft(re: Float64Array, im: Float64Array): void {
	for (let size = 2; size <= N_FFT; size *= 2) {
		const half = size / 2;
		const step = N_FFT / size;
		for (let start = 0; start < N_FFT; start += size) {
			for (let k = 0; k < half; k++) {
				const c = cosTable[k * step]!;
				const s = sinTable[k * step]!;
				const a = start + k;
				const b = a + half;
				const tr = re[b]! * c + im[b]! * s;
				const ti = im[b]! * c - re[b]! * s;
				re[b] = re[a]! - tr;
				im[b] = im[a]! - ti;
				re[a]! += tr;
				im[a]! += ti;
			}
		}
	}
}

// Slaney mel scale: linear below 1 kHz, logarithmic above.
const LOG_STEP = Math.log(6.4) / 27;
const hzToMel = (hz: number) => (hz < 1000 ? (3 * hz) / 200 : 15 + Math.log(hz / 1000) / LOG_STEP);
const melToHz = (mel: number) => (mel < 15 ? (200 * mel) / 3 : 1000 * Math.exp(LOG_STEP * (mel - 15)));

interface MelFilter {
	start: number;
	weights: Float32Array;
}

const melFilters: MelFilter[] = (() => {
	const top = hzToMel(SAMPLE_RATE / 2);
	const edges = Array.from({ length: MEL_BINS + 2 }, (_, i) => melToHz((top * i) / (MEL_BINS + 1)));
	return Array.from({ length: MEL_BINS }, (_, m) => {
		const [low, centre, high] = [edges[m]!, edges[m + 1]!, edges[m + 2]!];
		const all = Array.from({ length: FREQ_BINS }, (_, bin) => {
			const hz = (bin * SAMPLE_RATE) / N_FFT;
			const weight = Math.min((hz - low) / (centre - low), (high - hz) / (high - centre));
			return Math.max(0, weight) * (2 / (high - low));
		});
		const start = Math.max(0, all.findIndex((w) => w > 0));
		const end = all.reduce((last, w, i) => (w > 0 ? i + 1 : last), start);
		return { start, weights: Float32Array.from(all.slice(start, end)) };
	});
})();

/**
 * Adds noise far too faint to hear. Without it, the exact zeros of a muted microphone
 * make the model invent whole sentences. The noise is the same on every call, so that
 * the same audio always gives the same text.
 */
function dither(audio: Float32Array): Float32Array {
	let state = 1;
	const uniform = () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return (state + 0.5) / 2 ** 32;
	};
	return audio.map((sample) => sample + DITHER * Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform()));
}

/** Returns `frames * MEL_BINS` values, frame by frame, normalised per mel bin. */
export function logMel(recording: Float32Array): { data: Float32Array; frames: number } {
	const audio = dither(recording);
	const frames = Math.floor(audio.length / HOP);
	const data = new Float32Array(frames * MEL_BINS);
	const re = new Float64Array(N_FFT);
	const im = new Float64Array(N_FFT);
	const power = new Float64Array(FREQ_BINS);

	for (let t = 0; t < frames; t++) {
		const origin = t * HOP - N_FFT / 2;
		for (let i = 0; i < N_FFT; i++) {
			const at = origin + i;
			let sample = 0;
			if (at >= 0 && at < audio.length) {
				sample = at === 0 ? audio[0]! : audio[at]! - PREEMPHASIS * audio[at - 1]!;
			}
			re[bitReversed[i]!] = sample * window[i]!;
		}
		im.fill(0);
		fft(re, im);
		for (let k = 0; k < FREQ_BINS; k++) power[k] = re[k]! * re[k]! + im[k]! * im[k]!;
		for (let m = 0; m < MEL_BINS; m++) {
			const { start, weights } = melFilters[m]!;
			let energy = 0;
			for (let k = 0; k < weights.length; k++) energy += weights[k]! * power[start + k]!;
			data[t * MEL_BINS + m] = Math.log(energy + LOG_GUARD);
		}
	}

	for (let m = 0; m < MEL_BINS; m++) {
		let sum = 0;
		for (let t = 0; t < frames; t++) sum += data[t * MEL_BINS + m]!;
		const mean = sum / frames;
		let squares = 0;
		for (let t = 0; t < frames; t++) squares += (data[t * MEL_BINS + m]! - mean) ** 2;
		const scale = 1 / (Math.sqrt(squares / Math.max(1, frames - 1)) + STD_EPSILON);
		for (let t = 0; t < frames; t++) {
			data[t * MEL_BINS + m] = (data[t * MEL_BINS + m]! - mean) * scale;
		}
	}
	return { data, frames };
}
