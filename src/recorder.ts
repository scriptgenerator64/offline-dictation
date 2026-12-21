import { keepAwake } from './awake.ts';
import { SAMPLE_RATE } from './protocol.ts';

const WORKLET = `registerProcessor('capture', class extends AudioWorkletProcessor {
	process([input]) {
		if (input[0]) this.port.postMessage(input[0].slice());
		return true;
	}
});`;

/** The microphone of the recording before, which stays open for a moment after it stops. */
let closing = Promise.resolve();

/** Microphone capture as mono 16 kHz samples. */
export class Recorder {
	// The speakers set the pace by default, so a recording would stop whenever they stall. iPhones ignore `sinkId`.
	// Without speakers, Windows wakes a minimised window's audio only every 15.6 ms and drops any block it was late
	// for, so the blocks must be longer than that. The usual 10 ms lost a third of the sound.
	private readonly context = new AudioContext({ sampleRate: SAMPLE_RATE, sinkId: { type: 'none' }, latencyHint: 0.05 });
	private stream: MediaStream | undefined;
	private capture: AudioWorkletNode | undefined;
	private allowSleep: (() => void) | undefined;

	/** `onLost` is called when the microphone goes away, as when a headset is unplugged. */
	async start(onAudio: (samples: Float32Array) => void, onLost: () => void): Promise<void> {
		// Else the one before would let the screen sleep, a switch that phones don't count, while this one records.
		await closing;
		this.allowSleep = keepAwake(); // Before the microphone prompt, as browsers grant it only shortly after a tap.
		try {
			this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false } });
			this.stream.getAudioTracks()[0]!.addEventListener('ended', onLost);
			const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
			await this.context.audioWorklet.addModule(url);
			URL.revokeObjectURL(url);
			const capture = (this.capture = new AudioWorkletNode(this.context, 'capture', { channelCount: 1, channelCountMode: 'explicit' }));
			capture.port.onmessage = ({ data }: MessageEvent<Float32Array>) => onAudio(data);
			this.context.createMediaStreamSource(this.stream).connect(capture);
			capture.connect(this.context.destination); // Silent, but Safari only runs nodes that lead somewhere.
			void this.context.resume();
		} catch (error) {
			this.close();
			throw error;
		}
	}

	async stop(): Promise<void> {
		await (closing = sleep(200).then(() => this.close())); // People stop on their last syllable.
	}

	private close(): void {
		if (this.capture) this.capture.port.onmessage = null; // Sound that is still on its way would count as recording.
		this.stream?.getTracks().forEach((track) => track.stop());
		this.allowSleep?.();
		void this.context.close();
	}
}
