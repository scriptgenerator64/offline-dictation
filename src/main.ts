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

// The loaded model takes about half a gigabyte, which phones want back quickly.
const IDLE_MS = Platform.isMobile ? 60_000 : 600_000;

export default class OfflineDictation extends Plugin {
	settings: Settings = DEFAULT_SETTINGS;
	/** The model is on this device. All vaults share it. */
	installed = false;
	/** The model download. It carries on when the setup screen is closed. */
	download = { running: false, bytes: 0, error: '' };
	/** Tells the setup screen when the download starts or ends ('change'), and of its 'progress'. */
	readonly events = new Events();
	readonly engine = new Engine(this.app);
	private indicator!: Indicator;
	private dictation: Dictation | undefined;
	private busy = false;
	private idleTimer = 0;
	/** While the microphone prompt is open, and whether the recording is still wanted when it closes. */
	private opening = false;
	private unwanted = false;

	get state(): 'idle' | 'recording' | 'working' {
		return this.busy ? 'working' : this.dictation ? 'recording' : 'idle';
	}

	async onload(): Promise<void> {
		this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<Settings> | null) };
		this.installed = await isInstalled();
		this.addSettingTab(new OfflineDictationSettingTab(this.app, this));
		this.indicator = new Indicator(this, () => void this.toggle());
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
		this.unwanted = true;
		this.discard();
		window.clearTimeout(this.idleTimer);
		this.engine.turnOff();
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
			this.installed = true;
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
		this.installed = await isInstalled();
	}

	/** Starts a recording, or stops the one that is running. */
	async toggle(): Promise<void> {
		if (this.busy) {
			if (this.opening) this.unwanted = true; // A second press, or the microphone gone, before it started.
			return;
		}
		if (!this.dictation && !this.installed) {
			new SetupModal(this.app, this).open();
			return;
		}
		this.busy = true;
		window.clearTimeout(this.idleTimer);
		try {
			if (this.dictation) await this.finish(this.dictation);
			else await this.start();
		} finally {
			this.busy = false;
			this.closeEngineWhenIdle();
		}
	}

	private async start(): Promise<void> {
		const { language, clean } = this.settings;
		const dictation = new Dictation(this.engine, { language, style: clean ? 'clean' : 'verbatim' }, this.indicator);
		this.opening = true;
		this.unwanted = false;
		try {
			await dictation.start(() => {
				new Notice('The microphone went away, so the recording stopped.');
				void this.toggle();
			});
			if (this.unwanted) dictation.discard();
			else this.dictation = dictation;
		} catch (error) {
			new Notice(`Can’t use the microphone: ${messageOf(error)}`);
		} finally {
			this.opening = false;
		}
	}

	private async finish(dictation: Dictation): Promise<void> {
		this.dictation = undefined;
		const target = currentTarget(this.app);
		let text: string;
		try {
			text = await dictation.finish();
		} catch (error) {
			this.engine.close();
			const failed = `Transcription failed: ${messageOf(error)}`;
			try {
				const path = await this.app.fileManager.getAvailablePathForAttachment('Dictation.wav');
				await this.app.vault.createBinary(path, encodeWav(dictation.audio, SAMPLE_RATE));
				new Notice(`${failed}\n\nYour recording is saved as ${path}`, 0);
			} catch (saveError) {
				new Notice(`${failed}\n\nThe recording could not be saved either: ${messageOf(saveError)}`, 0);
			}
			return;
		}
		if (!text) return void new Notice('No speech detected.');
		// The note may have been deleted in the meantime. Then the text goes where it goes when no note is open.
		await insert(this.app, target, text)
			.catch(() => insert(this.app, { file: null, editor: undefined }, text))
			.catch((error) => new Notice(`The text could not be added: ${messageOf(error)}\n\n${text}`, 0));
	}

	private discard(): void {
		this.dictation?.discard();
		this.dictation = undefined;
		this.closeEngineWhenIdle();
	}

	private closeEngineWhenIdle(): void {
		window.clearTimeout(this.idleTimer);
		if (this.state === 'idle') this.idleTimer = window.setTimeout(() => this.engine.close(), IDLE_MS);
	}
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
