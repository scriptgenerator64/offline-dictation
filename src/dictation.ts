import type { Engine } from './engine.ts';
import { SAMPLE_RATE } from './engine/features.ts';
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
	private readonly segmenter = new Segmenter((audio) => {
		const piece = this.transcribe(audio);
		piece.catch(() => {}); // finish() reports it.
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
		this.engine.load().catch(() => {}); // Loads while the user is speaking. finish() reports a failure.
		await recording;
		this.indicator.start();
	}

	/** Stops recording and waits for the words that are still being transcribed. */
	async finish(): Promise<string> {
		try {
			await this.recorder.stop();
			this.indicator.transcribing();
			this.segmenter.finish();
			return join(await Promise.all(this.pieces));
		} finally {
			this.indicator.hide();
		}
	}

	discard(): void {
		this.indicator.hide();
		void this.recorder.stop();
	}

	private async transcribe(audio: Float32Array): Promise<Transcript> {
		const attempt = async () => {
			await this.engine.load();
			return this.engine.request('transcribe', { audio, options: this.options });
		};
		return attempt().catch(attempt); // An engine that crashed starts again from nothing, so a second try is worth it.
	}
}
