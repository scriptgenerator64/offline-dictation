import { Events, Notice, Platform, Plugin } from 'obsidian';
import { keepAwake } from './awake.ts';
import { Dictation } from './dictation.ts';
import { Engine } from './engine.ts';
import { SAMPLE_RATE } from './engine/features.ts';
import { isInstalled } from './engine/files.ts';
import { Indicator } from './indicator.ts';
import { currentTarget, insert } from './note.ts';
import { DEFAULT_SETTINGS, type Settings, OfflineDictationSettingTab } from './settings.ts';
import { SetupModal } from './setup.ts';
import { encodeWav } from './wav.ts';

/** State of this device only. It must not sync, unlike the settings. */
interface DeviceState {
	/** The model is on this device. All vaults share it. */
	installed: boolean;
	/** A recording has produced text. */
	tried: boolean;
}

const DEVICE_KEY = 'offline-dictation';
// The loaded model takes about half a gigabyte, which phones want back quickly.
const IDLE_MS = Platform.isMobile ? 60_000 : 600_000;

export default class OfflineDictation extends Plugin {
	settings: Settings = DEFAULT_SETTINGS;
	device: DeviceState = { installed: false, tried: false };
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
		const device = this.app.loadLocalStorage(DEVICE_KEY) as Partial<DeviceState> | null;
		this.device = { ...this.device, ...device, installed: await isInstalled() };
		this.addSettingTab(new OfflineDictationSettingTab(this.app, this));
		this.indicator = new Indicator(this, () => void this.toggle());
		const ribbonIcon = this.addRibbonIcon('mic', 'Toggle recording', () => void this.toggle());
		this.events.on('change', () => ribbonIcon.toggleClass('is-active', this.state === 'recording'));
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
		// In the background, timers stand still, and phones first close the apps that hold the most memory.
		if (Platform.isMobile) {
			this.registerDomEvent(document, 'visibilitychange', () => {
				if (document.hidden && this.state === 'idle' && !this.download.running) this.engine.close();
			});
		}
	}

	onunload(): void {
		this.discard();
		window.clearTimeout(this.idleTimer);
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
			new Notice('Offline Dictation is ready.');
		} catch (error) {
			this.download.error = messageOf(error);
		}
		allowSleep();
		this.engine.close();
		this.download.running = false;
		this.events.trigger('change');
	}

	async removeModel(): Promise<void> {
		await this.engine.request('remove', undefined);
		this.engine.close();
		this.download.bytes = 0;
		this.updateDevice({ installed: await isInstalled() });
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
			this.closeEngineWhenIdle();
			this.events.trigger('change');
		}
	}

	/** Ends a trial recording whose window was closed. */
	endTrial(): void {
		if (this.show) this.discard();
	}

	private async start(show?: (text: string) => void): Promise<void> {
		const { language, clean } = this.settings;
		const dictation = new Dictation(this.engine, { language, style: clean ? 'clean' : 'verbatim' }, this.indicator);
		this.show = show;
		try {
			await dictation.start(() => void this.toggle());
			if (this.show === show) this.dictation = dictation;
			else dictation.discard();
		} catch (error) {
			new Notice(`Could not use the microphone: ${messageOf(error)}`);
		}
	}

	private async finish(dictation: Dictation): Promise<void> {
		this.dictation = undefined;
		const { show } = this;
		const target = currentTarget(this.app);
		try {
			const text = await dictation.finish();
			if (!text) {
				new Notice('No speech heard.');
			} else {
				this.updateDevice({ tried: true });
				if (show) show(text);
				else await insert(this.app, target, text);
			}
		} catch (error) {
			this.engine.close();
			const path = await this.app.fileManager.getAvailablePathForAttachment('Dictation.wav');
			await this.app.vault.createBinary(path, encodeWav(dictation.audio, SAMPLE_RATE));
			new Notice(`Transcription failed: ${messageOf(error)}\n\nYour recording is saved as ${path}`, 0);
		}
	}

	private discard(): void {
		this.dictation?.discard();
		this.dictation = undefined;
		this.show = undefined;
		this.closeEngineWhenIdle();
		this.events.trigger('change');
	}

	private closeEngineWhenIdle(): void {
		window.clearTimeout(this.idleTimer);
		if (this.state === 'idle') this.idleTimer = window.setTimeout(() => this.engine.close(), IDLE_MS);
	}
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
