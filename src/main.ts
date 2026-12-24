import { Events, Notice, Platform, Plugin } from 'obsidian';
import { keepAwake } from './awake.ts';
import { Dictation } from './dictation.ts';
import { Engine } from './engine.ts';
import { DOWNLOAD_BYTES, onDevice } from './engine/files.ts';
import { Indicator } from './indicator.ts';
import { currentTarget, insert, type Target } from './note.ts';
import { messageOf, type ModelName, SAMPLE_RATE } from './protocol.ts';
import { concat } from './segmenter.ts';
import { DEFAULT_SETTINGS, type Settings, OfflineDictationSettingTab } from './settings.ts';
import { t } from './i18n.ts';
import { HowToModal, SetupModal, trigger } from './setup.ts';
import { encodeWav } from './wav.ts';

// The loaded model takes about half a gigabyte, which phones want back quickly.
const IDLE_MS = Platform.isMobile ? 60_000 : 600_000;
/** How far behind transcribing may be when a new recording starts: two pieces. A device slower than speech would otherwise fall further behind with every recording. */
const BEHIND_SECONDS = 20;
/** The longest piece of a recording, with its lead-in. */
const CHECK_SECONDS = 12;
/** What this device remembers: the model it uses, and that the setup has opened by itself. */
const MODEL = 'offline-dictation-model';
const WELCOMED = 'offline-dictation-welcomed';
/** Why a download stopped, if the models were deleted meanwhile. */
const DELETED = 'Deleted';

export default class OfflineDictation extends Plugin {
	settings: Settings = DEFAULT_SETTINGS;
	/** The models on this device. All vaults share them. */
	installed: Record<ModelName, boolean> = { nano: false, full: false };
	/** What the models take on this device, unfinished downloads included. */
	bytes = 0;
	/** The model download. It carries on when the setup screen is closed. `checking` is the test run at its end. */
	download: { running: boolean; checking: boolean; done: number; error: string; model: ModelName } = { running: false, checking: false, done: 0, error: '', model: 'nano' };
	/** The setup window is open, and tells what happens, so that no notice has to. */
	setupOpen = false;
	/** Tells the setup window and the settings that something about the models changed ('change'), and of the download's 'progress'. */
	readonly events = new Events();
	readonly engine = new Engine(this.app);
	/** Apart from the other, so that dictation works while a model downloads. */
	private readonly downloader = new Engine(this.app);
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
		await this.findModels();
		if (this.engine.diedTrying()) this.backToNano();
		this.engine.use(this.model);
		this.engine.onFallBack = () => this.backToNano();
		this.registerDomEvent(window, 'pagehide', () => this.engine.proven());
		this.addSettingTab(new OfflineDictationSettingTab(this.app, this));
		this.indicator = new Indicator(this, () => void this.toggle());
		this.addCommand({ id: 'toggle-recording', name: t('toggleRecording'), icon: 'mic', callback: () => void this.toggle() });
		this.addCommand({
			id: 'discard-recording',
			name: t('discardRecording'),
			icon: 'mic-off',
			checkCallback: (checking) => {
				if (!this.dictation) return false;
				if (!checking) this.discard();
				return true;
			},
		});
		// The first time in a vault, the setup opens by itself. After that, only when a recording needs it.
		if (!this.app.loadLocalStorage(WELCOMED)) {
			this.app.workspace.onLayoutReady(() => {
				this.app.saveLocalStorage(WELCOMED, true);
				if (!this.installed.nano) new SetupModal(this.app, this).open();
				else if (!trigger.isOn(this.app)) {
					// Another vault downloaded the model, but shortcuts and swipes belong to one vault.
					trigger.turnOn(this.app);
					new HowToModal(this.app).open();
				}
			});
		}
		// In the background, timers stand still, and phones first close the apps that hold the most memory.
		if (Platform.isMobile) {
			this.registerDomEvent(document, 'visibilitychange', () => {
				if (document.hidden && this.state === 'idle') this.engine.close();
			});
		}
	}

	onunload(): void {
		this.unwanted = true;
		this.discard();
		window.clearTimeout(this.idleTimer);
		this.engine.turnOff();
		this.downloader.turnOff();
	}

	/** The model that dictation uses. It belongs to the device, so it is not in the settings, which may sync. */
	get model(): ModelName {
		return this.installed.full && this.app.loadLocalStorage(MODEL) !== 'nano' ? 'full' : 'nano';
	}

	setModel(model: ModelName): void {
		this.app.saveLocalStorage(MODEL, model);
		this.engine.use(this.model);
	}

	/** For whenever the big model fails. It can be picked again in the settings. */
	private backToNano(): void {
		this.setModel('nano');
		this.events.trigger('change');
		new Notice(t('modelFailed'), 0);
	}

	private async findModels(): Promise<void> {
		({ installed: this.installed, bytes: this.bytes } = await onDevice());
	}

	/** Downloads a model, or continues a download that stopped. Nano comes first, so that dictation soon works. */
	async install(model: ModelName): Promise<void> {
		if (this.download.running) return;
		const missing = (['nano', 'full'] as const).filter((name) => (name === 'nano' || name === model) && !this.installed[name]);
		const total = missing.reduce((sum, name) => sum + DOWNLOAD_BYTES[name], 0);
		this.download = { running: true, checking: false, done: 0, error: '', model };
		this.events.trigger('change');
		const allowSleep = keepAwake();
		let before = 0;
		try {
			for (const name of missing) {
				this.downloader.onDownload = (done) => {
					this.download.done = (before + done * DOWNLOAD_BYTES[name]) / total;
					this.events.trigger('progress');
				};
				await this.downloader.request('install', name);
				before += DOWNLOAD_BYTES[name];
				this.installed[name] = true;
				this.events.trigger('change');
			}
			if (model === 'full' && !(await this.check())) this.backToNano();
			else {
				this.setModel(model);
				if (missing[0] === 'full') new Notice(t('modelOn'));
				else if (!this.setupOpen) new Notice(t('ready', { how: trigger.howTo(this.app) }), 10_000);
			}
		} catch (error) {
			this.download.error = messageOf(error);
			console.error(error);
			if (!this.setupOpen && this.download.error !== DELETED) new Notice(t('stoppedNotice'));
		}
		allowSleep();
		this.downloader.close();
		await this.findModels();
		this.download.running = this.download.checking = false;
		this.events.trigger('change');
	}

	/**
	 * Runs the big model once on as much sound as a recording sends at a time. If it is too much for the device,
	 * that shows here, and not in the middle of the first recording.
	 */
	private async check(): Promise<boolean> {
		this.setModel('nano'); // Until it works. Phones may close Obsidian here.
		this.download.checking = true;
		this.events.trigger('change');
		this.downloader.close();
		this.downloader.use('full');
		const attempt = () => this.downloader.attempt(new Float32Array(CHECK_SECONDS * SAMPLE_RATE), { language: 'en', style: 'clean' }, true).then(() => true);
		return attempt().catch(() => false);
	}

	async removeModels(): Promise<void> {
		this.downloader.close(DELETED); // Stops a download, which would hold on to its file.
		this.engine.close();
		await this.engine.request('remove', undefined);
		this.engine.close();
		this.app.saveLocalStorage(MODEL, null);
		this.download = { ...this.download, done: 0, error: '' };
		await this.findModels();
		this.engine.use(this.model);
		this.events.trigger('change');
	}

	/** Starts a recording, or stops the one that is running. A new one can start while the last is transcribed. */
	async toggle(): Promise<void> {
		if (this.busy) {
			this.unwanted = true; // A second press, or the microphone gone, before it started.
			return;
		}
		if (this.dictation) return this.finish(this.dictation);
		if (!this.installed.nano) {
			new SetupModal(this.app, this).open();
			return;
		}
		if ([...this.finishing].reduce((sum, { waiting }) => sum + waiting, 0) > BEHIND_SECONDS) {
			new Notice(t('busy'));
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
				new Notice(t('micGone'));
				void this.toggle();
			});
			if (this.unwanted) dictation.discard();
			else this.dictation = dictation;
		} catch (error) {
			new Notice(t('micFailed', { error: messageOf(error) }));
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
			const failed = t('failed', { error: messageOf(error) });
			await this.findModels(); // If the model is gone, the next press opens the setup.
			try {
				const path = await this.app.fileManager.getAvailablePathForAttachment(`${t('newNote')}.wav`);
				await this.app.vault.createBinary(path, encodeWav(concat(dictation.audio)));
				new Notice(`${failed}\n\n${t('saved', { path })}`, 0);
			} catch (saveError) {
				new Notice(`${failed}\n\n${t('notSaved', { error: messageOf(saveError) })}`, 0);
			}
			return;
		}
		if (!text) return void new Notice(t('noSpeech'));
		// The note may have been deleted in the meantime. Then the text goes where it goes when no note is open.
		await insert(this.app, target, text)
			.catch(() => insert(this.app, { file: null, editor: undefined }, text))
			.catch((error) => new Notice(`${t('notAdded', { error: messageOf(error) })}\n\n${text}`, 0));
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
