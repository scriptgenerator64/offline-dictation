import { type App, type EventRef, type Hotkey, Modal, Platform, ProgressBarComponent, Setting } from 'obsidian';
import type OfflineDictation from './main.ts';
import { DOWNLOAD_BYTES, TOO_OLD } from './engine/files.ts';
import { percent, size, t } from './i18n.ts';
import type { ModelName } from './protocol.ts';

const COMMAND = 'offline-dictation:toggle-recording';

/** Parts of Obsidian that have no public API. */
type Internals = App & {
	vault: { getConfig(key: string): unknown; setConfig(key: string, value: unknown): void };
	hotkeyManager: {
		customKeys?: Record<string, Hotkey[] | undefined>;
		defaultKeys?: Record<string, Hotkey[] | undefined>;
		getHotkeys(id: string): Hotkey[] | undefined;
		setHotkeys(id: string, hotkeys: Hotkey[]): void;
		printHotkeyForCommand(id: string): string;
		save(): Promise<void>;
	};
	commands: { executeCommandById(id: string): boolean };
	setting: { open(): void; openTabById(id: string): { setQuery(query: string): void } };
};

/** What starts and stops a recording: a shortcut on computers, a swipe on phones and tablets. */
export const trigger = {
	/** The shortcut's keys, or none if there is no shortcut. */
	keys(app: App): string {
		return (app as Internals).hotkeyManager.printHotkeyForCommand(COMMAND);
	},
	isOn(app: App): boolean {
		return Platform.isMobile ? (app as Internals).vault.getConfig('mobilePullAction') === COMMAND : trigger.keys(app) !== '';
	},
	/** Leaves a shortcut alone that is there already, and never takes Alt+Q from another command. */
	turnOn(app: App): void {
		const { vault, hotkeyManager } = app as Internals;
		if (Platform.isMobile) return vault.setConfig('mobilePullAction', COMMAND);
		const all = { ...hotkeyManager.defaultKeys, ...hotkeyManager.customKeys };
		const taken = Object.values(all).some((keys) => keys?.some(({ modifiers, key }) => key.toUpperCase() === 'Q' && modifiers.join() === 'Alt'));
		if (trigger.isOn(app) || taken) return;
		hotkeyManager.setHotkeys(COMMAND, [{ modifiers: ['Alt'], key: 'Q' }]);
		void hotkeyManager.save();
	},
	/** In one sentence. */
	howTo(app: App): string {
		if (Platform.isMobile) return t('readySwipe');
		return trigger.isOn(app) ? t('readyPress', { keys: trigger.keys(app) }) : t('readyShortcut');
	},
	change(app: App): void {
		const { setting } = app as Internals;
		setting.open();
		setting.openTabById('hotkeys').setQuery('Offline Dictation');
	},
};

export const MODELS: Record<ModelName, string> = { nano: 'Cohere Transcribe 2 Nano', full: 'Cohere Transcribe 2 Full' };

/** A model, and what choosing it downloads. The big model brings Nano along, which steps in if it fails. */
function describe(model: ModelName, installed: Record<ModelName, boolean>): string {
	const needed = (['nano', 'full'] as const).filter((name) => (name === 'nano' || name === model) && !installed[name]);
	const bytes = needed.reduce((sum, name) => sum + DOWNLOAD_BYTES[name], 0);
	return t('withSize', { text: t(`${model}Desc`), size: size(bytes) });
}

/** Downloads a model: on a new device the one that is picked, and later the big one. Then shows how to use it. */
export class SetupModal extends Modal {
	private readonly plugin: OfflineDictation;
	private choice: ModelName;
	/** Dictation works already, and this is about the big model only. */
	private readonly upgrade: boolean;
	private refs: EventRef[] = [];
	private progress: { bar: ProgressBarComponent; text: HTMLElement; from: { time: number; done: number } | undefined } | undefined;

	constructor(app: App, plugin: OfflineDictation, choice: ModelName = 'nano') {
		super(app);
		this.plugin = plugin;
		this.choice = plugin.download.running || plugin.download.error ? plugin.download.model : choice;
		this.upgrade = plugin.installed.nano && this.choice === 'full';
	}

	onOpen(): void {
		this.setTitle(this.upgrade ? t('getModel', { model: MODELS.full }) : t('setupTitle'));
		this.modalEl.addClass('offline-dictation-setup');
		const { events } = this.plugin;
		this.refs = [events.on('change', () => this.render()), events.on('progress', () => this.showProgress(true))];
		this.plugin.setupOpen = true;
		this.render();
	}

	onClose(): void {
		for (const ref of this.refs) this.plugin.events.offref(ref);
		this.plugin.setupOpen = false;
		this.plugin.events.trigger('change');
	}

	private render(): void {
		const { contentEl, plugin } = this;
		const { running, error, model } = plugin.download;
		contentEl.empty();
		this.progress = undefined;
		if (running) this.running();
		else if (error === TOO_OLD) this.text(t('tooOld')); // Nothing to continue: the download can never work here.
		else if (error) {
			this.text(t('stoppedAt', { percent: percent(plugin.download.done) }));
			button(contentEl, t('continue'), () => void plugin.install(model));
		} else if (plugin.installed[this.choice]) {
			this.close();
			if (!this.upgrade) new HowToModal(this.app).open();
		} else this.choose();
	}

	private choose(): void {
		const { contentEl, plugin } = this;
		if (this.upgrade) {
			this.text(describe('full', plugin.installed));
			button(contentEl, t('download'), () => void plugin.install('full'));
			return;
		}
		this.text(t('pickModel'));
		for (const model of ['nano', 'full'] as const) {
			const row = new Setting(contentEl).setName(MODELS[model]).setDesc(describe(model, plugin.installed));
			if (model === 'full') row.setClass('offline-dictation-full');
			row.addButton((button) =>
				button
					.setCta()
					.setButtonText(t('download'))
					.onClick(() => {
						this.choice = model;
						trigger.turnOn(this.app);
						void plugin.install(model);
					}),
			);
		}
	}

	private running(): void {
		const { contentEl } = this;
		const text = contentEl.createDiv({ cls: 'offline-dictation-progress' });
		this.progress = { bar: new ProgressBarComponent(contentEl), text, from: undefined };
		this.showProgress();
		contentEl.createEl('p', { text: t('keepWriting'), cls: 'setting-item-description' });
	}

	private text(text: string): void {
		this.contentEl.createEl('p', { text });
	}

	/** The speed counts from the first news of this download, as what was there before may be from an earlier one. */
	private showProgress(news = false): void {
		if (!this.progress) return;
		const { done, checking } = this.plugin.download;
		const now = performance.now();
		const from = news ? (this.progress.from ??= { time: now, done }) : this.progress.from;
		const seconds = from ? (now - from.time) / 1000 : 0;
		const minutesLeft = from ? Math.ceil((1 - done) / ((done - from.done) / seconds) / 60) : NaN;
		const known = seconds >= 5 && minutesLeft > 0 && Number.isFinite(minutesLeft);
		const text = known ? t('timeLeft', { percent: percent(done), minutes: minutesLeft }) : percent(done);
		this.progress.text.setText(checking ? t('testing') : text);
		this.progress.bar.setValue(done * 100);
	}
}

/** Shows how to start and stop, once, after the setup. */
export class HowToModal extends Modal {
	onOpen(): void {
		const { app, contentEl } = this;
		this.modalEl.addClass('offline-dictation-setup');
		if (!Platform.isMobile && !trigger.isOn(app)) {
			this.setTitle(t('pickShortcut'));
			contentEl.createEl('p', { text: t('shortcutTaken', { keys: Platform.isMacOS ? '⌥ Q' : 'Alt + Q', command: t('toggleRecording') }) });
			button(contentEl, t('openList'), () => {
				this.close();
				trigger.change(app);
			});
			return;
		}
		if (Platform.isMobile) {
			this.setTitle(t('swipeToTalk'));
			const how = contentEl.createDiv({ cls: 'offline-dictation-how' });
			drawSwipe(how);
			how.createEl('p', { text: t('swipeToStop') });
		} else {
			const [before = '', after = ''] = t('pressToTalk', { keys: '\n' }).split('\n');
			this.titleEl.appendText(before);
			// Obsidian writes a Mac's keys as signs only, and not every keyboard has the sign for Option on it.
			for (const key of trigger.keys(app).split(/ \+ | /)) this.titleEl.createEl('kbd', { text: key === '⌥' ? '⌥ Option' : key });
			this.titleEl.appendText(after);
			contentEl.createEl('p', { text: t('pressToStop') });
			// Obsidian ignores shortcuts while a window is open, but people press what they have just read.
			const { commands, hotkeyManager } = app as Internals;
			for (const { modifiers, key } of hotkeyManager.getHotkeys(COMMAND) ?? []) {
				this.scope.register(modifiers, key, () => {
					this.close();
					commands.executeCommandById(COMMAND);
					return false;
				});
			}
		}
		button(contentEl, t('gotIt'), () => this.close());
	}
}

function button(parent: HTMLElement, text: string, onClick: () => void): void {
	parent.createDiv({ cls: 'modal-button-container' }).createEl('button', { text, cls: 'mod-cta' }).onclick = onClick;
}

/** A few seconds that repeat: swipe, talk, swipe again, and the words are in the note. The timing is in styles.css. */
function drawSwipe(parent: HTMLElement): void {
	const svg = parent.createSvg('svg', { attr: { viewBox: '0 0 200 150', 'aria-hidden': 'true' } });
	const add = (tag: 'path' | 'rect' | 'circle' | 'g', cls: string, attr: Record<string, string | number> = {}, into: SVGElement = svg) =>
		into.createSvg(tag, { cls: `offline-dictation-${cls}`, attr });
	add('path', 'phone', { d: 'M28 148V33A26 26 0 0 1 54 7h92a26 26 0 0 1 26 26v115' });
	for (const cx of [50, 150]) add('circle', 'line', { cx, cy: 44, r: 6 });
	[88, 100, 62].forEach((width, i) => add('rect', 'words', { x: 50, y: 76 + i * 20, width, height: 7, rx: 3.5 }));
	const voice = add('g', 'voice');
	for (let i = 0; i < 5; i++) add('rect', 'wave', { x: 74 + i * 11, y: 83, width: 6, height: 30, rx: 3 }, voice);
	add('circle', 'finger', { cx: 100, cy: 44, r: 13 });
}
