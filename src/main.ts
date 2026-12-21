import { Events, Notice, Platform, Plugin } from 'obsidian';
import { keepAwake } from './awake.ts';
import { Dictation } from './dictation.ts';
import { Engine } from './engine.ts';
import { isInstalled } from './engine/files.ts';
import { Indicator } from './indicator.ts';
import { currentTarget, insert, type Target } from './note.ts';
import { messageOf } from './protocol.ts';
import { concat } from './segmenter.ts';
import { DEFAULT_SETTINGS, type Settings, OfflineDictationSettingTab } from './settings.ts';
import { SetupModal } from './setup.ts';
import { encodeWav } from './wav.ts';

// The loaded model takes about half a gigabyte, which phones want back quickly.
const IDLE_MS = Platform.isMobile ? 60_000 : 600_000;
/** How far behind transcribing may be when a new recording starts: two pieces. A device slower than speech would otherwise fall further behind with every recording. */
const BEHIND_SECONDS = 20;

export default class OfflineDictation extends Plugin {
	settings: Settings = DEFAULT_SETTINGS;
	/** The model is on this device. All vaults share it. */
	installed = false;
	/** The model download. It carries on when the setup screen is closed. */
	download = { running: false, done: 0, error: '' };
	/** Tells the setup screen when the download starts or ends ('change'), and of its 'progress'. */
	readonly events = new Events();
	readonly engine = new Engine(this.app);
	private indicator!: Indicator;
	private dictation: Dictation | undefined;
	/** While the microphone opens. */
	private busy = false;
	/** Recordings that have stopped, and whose text is not in yet. */
	private readonly finishing = new Set<Dictation>();
	/** The texts go in one after another, in the order they were said. */
	private inserting = Promise.resolve();
	private idleTimer = 0;
	/** Set by a press while busy. start() looks at it once the microphone prompt has closed. */
	private unwanted = false;

	get state(): 'idle' | 'recording' | 'working' {
		return this.dictation ? 'recording' : this.busy || this.finishing.size ? 'working' : 'idle';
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
		this.engine.onDownload = (done) => {
			this.download.done = done;
			this.events.trigger('progress');
		};
		try {
			await this.engine.request('install', undefined);
			this.installed = true;
			new Notice('Offline Dictation is ready.');
		} catch (error) {
			this.download.error = messageOf(error);
			new Notice(`The speech model download stopped: ${this.download.error}`);
		}
		allowSleep();
		this.engine.close();
		this.download.running = false;
		this.events.trigger('change');
	}

	async removeModel(): Promise<void> {
		await this.engine.request('remove', undefined);
		this.engine.close();
		this.download.done = 0;
		this.installed = await isInstalled();
	}

	/** Starts a recording, or stops the one that is running. A new one can start while the last is transcribed. */
	async toggle(): Promise<void> {
		if (this.busy) {
			this.unwanted = true; // A second press, or the microphone gone, before it started.
			return;
		}
		if (this.dictation) return this.finish(this.dictation);
		if (!this.installed) {
			new SetupModal(this.app, this).open();
			return;
		}
		if ([...this.finishing].reduce((sum, { waiting }) => sum + waiting, 0) > BEHIND_SECONDS) {
			new Notice('Still transcribing. Try again in a moment.');
			return;
		}
		this.busy = true;
		window.clearTimeout(this.idleTimer);
		try {
			await this.start();
		} finally {
			this.busy = false;
			this.closeEngineWhenIdle();
		}
	}

	private async start(): Promise<void> {
		const { language, clean } = this.settings;
		const dictation = new Dictation(this.engine, { language, style: clean ? 'clean' : 'verbatim' }, this.indicator);
		this.unwanted = false;
		try {
			await dictation.start(() => {
				if (!this.busy && this.dictation !== dictation) return; // Already stopped, so toggle() would start a new one.
				new Notice('The microphone went away, so the recording stopped.');
				void this.toggle();
			});
			if (this.unwanted) dictation.discard();
			else this.dictation = dictation;
		} catch (error) {
			new Notice(`Can’t use the microphone: ${messageOf(error)}`);
		}
	}

	private async finish(dictation: Dictation): Promise<void> {
		this.dictation = undefined;
		this.finishing.add(dictation);
		const target = currentTarget(this.app);
		const text = dictation.finish();
		text.catch(() => {}); // put() reports it, maybe only once the text before is in.
		const turn = this.inserting.then(() => this.put(dictation, target, text));
		this.inserting = turn.catch(() => {}); // An error here must not hold back the texts that come after.
		try {
			await turn;
		} finally {
			this.finishing.delete(dictation);
			this.closeEngineWhenIdle();
		}
	}

	private async put(dictation: Dictation, target: Target, pending: Promise<string>): Promise<void> {
		let text: string;
		try {
			text = await pending;
		} catch (error) {
			// The engine closes itself when it fails. Closing it here would also fail a recording still being transcribed.
			const failed = `Transcription failed: ${messageOf(error)}`;
			this.installed = await isInstalled(); // If the model is gone, the next press opens the setup.
			try {
				const path = await this.app.fileManager.getAvailablePathForAttachment('Dictation.wav');
				await this.app.vault.createBinary(path, encodeWav(concat(dictation.audio)));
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
