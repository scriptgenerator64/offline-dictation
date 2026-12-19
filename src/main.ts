import { Events, Notice, Platform, Plugin } from 'obsidian';
import { keepAwake } from './awake.ts';
import { Dictation } from './dictation.ts';
import { Engine } from './engine.ts';
import { SAMPLE_RATE } from './engine/features.ts';
import { Indicator } from './indicator.ts';
import { currentTarget, insert } from './note.ts';
import { DEFAULT_SETTINGS, type Settings, OfflineDictationSettingTab } from './settings.ts';
import { SetupModal } from './setup.ts';
import { encodeWav } from './wav.ts';

/** State of this device only. It must not sync, unlike the settings. */
interface DeviceState {
	installed: boolean;
	lastRun?: string;
}

const DEVICE_KEY = 'offline-dictation';
// The loaded model takes about half a gigabyte, which phones want back quickly.
const IDLE_MS = Platform.isMobile ? 60_000 : 600_000;

export default class OfflineDictation extends Plugin {
	settings: Settings = DEFAULT_SETTINGS;
	device: DeviceState = { installed: false };
	/** The model download. It carries on when the setup screen is closed. */
	download = { running: false, bytes: 0, error: '' };
	/** Tells the setup screen of a 'change' of state, and of download 'progress'. */
	readonly events = new Events();
	readonly engine = new Engine();
	private indicator!: Indicator;
	private dictation: Dictation | undefined;
	private show: ((text: string) => void) | undefined;
	private busy = false;
	private idleTimer = 0;

	get state(): 'idle' | 'recording' | 'working' {
		return this.busy ? 'working' : this.dictation ? 'recording' : 'idle';
	}

	async onload(): Promise<void> {
		this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<Settings> | null) };
		this.device = { ...this.device, ...(this.app.loadLocalStorage(DEVICE_KEY) as Partial<DeviceState> | null) };
		this.addSettingTab(new OfflineDictationSettingTab(this.app, this));
		this.indicator = new Indicator(this, () => void this.toggle());
		this.addRibbonIcon('mic', 'Toggle recording', () => void this.toggle());
		this.addCommand({ id: 'toggle-recording', name: 'Toggle recording', icon: 'mic', callback: () => void this.toggle() });
		this.addCommand({
			id: 'discard-recording',
			name: 'Discard recording',
			icon: 'mic-off',
			checkCallback: (checking) => {
				if (!this.dictation) return false;
				if (!checking) this.discard();
				return true;
			},
		});
	}

	onunload(): void {
		window.clearTimeout(this.idleTimer);
		this.discard();
		this.engine.close();
	}

	updateDevice(change: Partial<DeviceState>): void {
		this.device = { ...this.device, ...change };
		this.app.saveLocalStorage(DEVICE_KEY, this.device);
	}

	/** Downloads the model, or continues a download that stopped. */
	async install(): Promise<void> {
		if (this.download.running) return;
		window.clearTimeout(this.idleTimer); // It would close the engine in the middle of the download.
		this.download = { ...this.download, running: true, error: '' };
		this.events.trigger('change');
		const allowSleep = keepAwake();
		this.engine.onDownload = (bytes) => {
			this.download.bytes = bytes;
			this.events.trigger('progress');
		};
		try {
			await this.engine.request('install', undefined);
			this.updateDevice({ installed: true });
			new Notice('Offline Dictation: the speech model is downloaded.');
		} catch (error) {
			this.download.error = messageOf(error);
		}
		allowSleep();
		this.engine.close();
		this.download.running = false;
		this.events.trigger('change');
	}

	async removeModel(): Promise<void> {
		this.engine.close();
		await this.engine.request('remove', undefined);
		this.engine.close();
		this.download.bytes = 0;
		this.updateDevice({ installed: false });
	}

	/** Starts a recording, or stops the one that is running. Its text goes to `show`, or into the note. */
	async toggle(show?: (text: string) => void): Promise<void> {
		if (this.busy) return;
		if (!this.dictation && !this.device.installed) {
			new SetupModal(this.app, this).open();
			return;
		}
		this.busy = true;
		window.clearTimeout(this.idleTimer);
		this.events.trigger('change');
		try {
			if (this.dictation) await this.finish(this.dictation);
			else await this.start(show);
		} finally {
			this.busy = false;
			this.events.trigger('change');
		}
	}

	private async start(show?: (text: string) => void): Promise<void> {
		const { language, clean } = this.settings;
		const dictation = new Dictation(this.engine, { language, style: clean ? 'clean' : 'verbatim' }, this.indicator);
		try {
			await dictation.start();
			this.dictation = dictation;
			this.show = show;
		} catch (error) {
			new Notice(`Could not use the microphone: ${messageOf(error)}`);
		}
	}

	private async finish(dictation: Dictation): Promise<void> {
		this.dictation = undefined;
		const target = currentTarget(this.app);
		const stopped = performance.now();
		try {
			const text = await dictation.finish();
			const { device } = await this.engine.load();
			const waited = ((performance.now() - stopped) / 1000).toFixed(1);
			if (!text) {
				new Notice('No speech was heard.');
			} else {
				this.updateDevice({ lastRun: `${dictation.seconds.toFixed(0)} s of speech, text ${waited} s after stopping, on the ${device.toUpperCase()}` });
				if (this.show) this.show(text);
				else await insert(this.app, target, text);
			}
		} catch (error) {
			this.engine.close();
			const path = await this.app.fileManager.getAvailablePathForAttachment('Dictation.wav');
			await this.app.vault.createBinary(path, encodeWav(dictation.audio, SAMPLE_RATE));
			new Notice(`${messageOf(error)}\n\nYour recording is saved as ${path}`, 0);
		}
		this.idleTimer = window.setTimeout(() => this.engine.close(), IDLE_MS);
	}

	private discard(): void {
		this.dictation?.discard();
		this.dictation = undefined;
		this.events.trigger('change');
	}
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
