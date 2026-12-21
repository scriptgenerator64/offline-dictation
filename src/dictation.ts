import type { Engine } from './engine.ts';
import { SAMPLE_RATE } from './protocol.ts';
import type { TranscribeOptions, Transcript } from './engine/nano.ts';
import type { Indicator } from './indicator.ts';
import { Recorder } from './recorder.ts';
import { join, Segmenter } from './segmenter.ts';

/** One recording, from the first swipe to the finished text. */
export class Dictation {
	readonly audio: Float32Array[] = [];
	private samples = 0;
	private readonly pieces: Promise<Transcript>[] = [];
	private readonly recorder = new Recorder();
	/** Seconds of sound sent to be transcribed, and not back yet. */
	waiting = 0;
	private readonly segmenter = new Segmenter((audio) => {
		const piece = this.transcribe(audio);
		const seconds = audio.length / SAMPLE_RATE;
		this.waiting += seconds;
		piece.finally(() => (this.waiting -= seconds)).catch(() => {}); // finish() reports a failure.
		this.pieces.push(piece);
	});
	private readonly engine: Engine;
	private readonly options: TranscribeOptions;
	private readonly indicator: Indicator;

	constructor(engine: Engine, options: TranscribeOptions, indicator: Indicator) {
		this.engine = engine;
		this.options = options;
		this.indicator = indicator;
	}

	async start(onLost: () => void): Promise<void> {
		const recording = this.recorder.start((samples) => {
			this.audio.push(samples);
			this.samples += samples.length;
			this.indicator.setSeconds(this.samples / SAMPLE_RATE);
			this.segmenter.push(samples);
		}, onLost);
		await recording;
		this.engine.load().catch(() => {}); // Loads while the user is speaking. finish() reports a failure.
		this.indicator.start();
	}

	/** Stops recording and waits for the words that are still being transcribed. */
	async finish(): Promise<string> {
		this.indicator.transcribing(); // At once: a second click on the indicator must not start a new recording.
		await this.recorder.stop();
		try {
			this.segmenter.finish();
			return join(await Promise.all(this.pieces));
		} finally {
			this.indicator.done();
		}
	}

	discard(): void {
		this.indicator.discard();
		void this.recorder.stop();
	}

	private async transcribe(audio: Float32Array): Promise<Transcript> {
		const attempt = async (tryGpu: boolean) => {
			await this.engine.load(tryGpu);
			return this.engine.request('transcribe', { audio, options: this.options });
		};
		// An engine that crashed starts again from nothing, so a second try is worth it. On the CPU, as the GPU may fail each time.
		return attempt(true).catch(() => attempt(false));
	}
}
